import { Database } from "bun:sqlite";

const FREE_SHIPPING_THRESHOLD = 7500;
const SHIPPING_COUNTRIES = ["US", "CA", "GB", "IE", "DE", "FR", "NL", "ES", "IT", "AU", "NZ"];
const MAX_PER_LINE = 10;

const raw = await Bun.stdin.text();
const method = raw.slice(0, Math.max(raw.indexOf(" "), 0)).toUpperCase();
const headerEnd = raw.indexOf("\r\n\r\n");
const body = headerEnd === -1 ? "" : raw.slice(headerEnd + 4);

function respond(status: string, payload: unknown): never {
  const json = JSON.stringify(payload);
  process.stdout.write(
    [
      `HTTP/1.1 ${status}`,
      "Content-Type: application/json",
      `Content-Length: ${Buffer.byteLength(json)}`,
      "Cache-Control: no-store",
      "",
      json,
    ].join("\r\n"),
  );
  process.exit(0);
}

if (method !== "POST") respond("405 Method Not Allowed", { error: "Use POST" });

let parsed: { items?: unknown };
try {
  parsed = JSON.parse(body) as { items?: unknown };
} catch {
  respond("400 Bad Request", { error: "Body must be JSON" });
}

if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
  respond("400 Bad Request", { error: "Cart is empty" });
}
if (parsed.items.length > 20) respond("400 Bad Request", { error: "Too many lines in cart" });

const requested = new Map<string, number>();
for (const entry of parsed.items) {
  const { variantId, quantity } = (entry ?? {}) as { variantId?: unknown; quantity?: unknown };
  if (typeof variantId !== "string" || !variantId) {
    respond("400 Bad Request", { error: "Each item needs a variantId" });
  }
  const count = Number(quantity);
  if (!Number.isInteger(count) || count < 1 || count > MAX_PER_LINE) {
    respond("400 Bad Request", {
      error: `Quantities must be whole numbers from 1 to ${MAX_PER_LINE}`,
    });
  }
  requested.set(variantId, (requested.get(variantId) ?? 0) + count);
}

const db = new Database("/storage/store/store.db", { readonly: true });
const placeholders = Array.from(requested.keys(), () => "?").join(", ");
const rows = db
  .query<
    {
      id: string;
      label: string;
      available: number;
      name: string;
      description: string;
      price_cents: number;
      printful_variant_id: number | null;
      color_name: string;
    },
    string[]
  >(
    `SELECT v.id, v.label, v.color_name, v.available, v.price_cents, v.printful_variant_id, p.name, p.description
     FROM variants v JOIN products p ON p.id = v.product_id
     WHERE v.id IN (${placeholders}) AND p.active = 1`,
  )
  .all(...requested.keys());
db.close();

// Print-on-demand has no stock to run down, so the only reasons to refuse a line are that it is not
// sold any more, has been switched off, or has no Printful variant to print.
const unavailable: { variantId: string; reason: string }[] = [];
for (const [variantId] of requested) {
  const row = rows.find((candidate) => candidate.id === variantId);
  if (!row) {
    unavailable.push({ variantId, reason: "No longer sold" });
  } else if (!row.available) {
    unavailable.push({ variantId, reason: "Temporarily unavailable" });
  } else if (!row.printful_variant_id) {
    unavailable.push({ variantId, reason: "Not currently printable" });
  }
}
if (unavailable.length > 0) {
  respond("409 Conflict", { error: "Some items are unavailable", unavailable });
}

const subtotal = rows.reduce((sum, row) => sum + row.price_cents * (requested.get(row.id) ?? 0), 0);

const branch = process.env._3B_BRANCH_ID ?? "";

// Stripe needs absolute return URLs, and this workflow is reachable on more than one hostname, so
// the shopper is sent back to the host they were already on. Only 3B hosts are honoured, because a
// client can put anything in the Host header.
const requestedHost = /^host:\s*(.+)$/im.exec(raw)?.[1]?.trim() ?? "";
const host = /^[a-z0-9.-]+\.(3b\.live|3b\.run)$/i.test(requestedHost)
  ? requestedHost
  : "joe.3b.live";

const storeUrl = new URL("/store", `https://${host}`);
if (branch) storeUrl.searchParams.set("branch", branch);
const cancelUrl = new URL(storeUrl);
cancelUrl.searchParams.set("status", "cancelled");

const successUrl = new URL(storeUrl);
successUrl.searchParams.set("status", "success");

const form = new URLSearchParams({
  mode: "payment",
  success_url: `${successUrl.toString()}&session_id={CHECKOUT_SESSION_ID}`,
  cancel_url: cancelUrl.toString(),
  "metadata[cart]": JSON.stringify(Object.fromEntries(requested)).slice(0, 480),
});

SHIPPING_COUNTRIES.forEach((country, index) => {
  form.set(`shipping_address_collection[allowed_countries][${index}]`, country);
});

rows.forEach((row, index) => {
  const quantity = requested.get(row.id) ?? 0;
  const prefix = `line_items[${index}]`;
  form.set(`${prefix}[quantity]`, String(quantity));
  form.set(`${prefix}[price_data][currency]`, "usd");
  form.set(`${prefix}[price_data][unit_amount]`, String(row.price_cents));
  form.set(`${prefix}[price_data][product_data][name]`, `${row.name} — ${row.color_name} / ${row.label}`);
  form.set(`${prefix}[price_data][product_data][description]`, row.description.slice(0, 240));
  form.set(`${prefix}[price_data][product_data][metadata][variant_id]`, row.id);
});

const standard =
  subtotal >= FREE_SHIPPING_THRESHOLD
    ? { name: "Free standard shipping (5-8 days)", amount: 0, min: 5, max: 8 }
    : { name: "Standard shipping (5-8 days)", amount: 600, min: 5, max: 8 };

[standard, { name: "Express (2-3 days)", amount: 1600, min: 2, max: 3 }].forEach((rate, index) => {
  const prefix = `shipping_options[${index}][shipping_rate_data]`;
  form.set(`${prefix}[type]`, "fixed_amount");
  form.set(`${prefix}[display_name]`, rate.name);
  form.set(`${prefix}[fixed_amount][amount]`, String(rate.amount));
  form.set(`${prefix}[fixed_amount][currency]`, "usd");
  form.set(`${prefix}[delivery_estimate][minimum][unit]`, "business_day");
  form.set(`${prefix}[delivery_estimate][minimum][value]`, String(rate.min));
  form.set(`${prefix}[delivery_estimate][maximum][unit]`, "business_day");
  form.set(`${prefix}[delivery_estimate][maximum][value]`, String(rate.max));
});

const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: form,
});

const text = await response.text();
if (!response.ok) {
  console.error(`Stripe ${response.status}: ${text}`);
  respond("502 Bad Gateway", { error: "Could not start checkout" });
}

const session = JSON.parse(text) as { id: string; url: string };
console.error(`Session ${session.id} — subtotal ${subtotal} cents across ${rows.length} lines`);
respond("200 OK", { url: session.url, id: session.id, subtotal });
