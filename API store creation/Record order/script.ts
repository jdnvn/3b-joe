import { Database } from "bun:sqlite";

const raw = await Bun.stdin.text();
const separator = /\r?\n\r?\n/.exec(raw);
const body = separator ? raw.slice(separator.index + separator[0].length) : raw;

function respond(status: string, note: string, extra: Record<string, string> = {}): never {
  const json = JSON.stringify({ status: note, ...extra });
  process.stdout.write(
    [
      `HTTP/1.1 ${status}`,
      "Content-Type: application/json",
      `Content-Length: ${Buffer.byteLength(json)}`,
      "",
      json,
    ].join("\r\n"),
  );
  process.exit(0);
}

type StripeEvent = {
  id?: string;
  type?: string;
  data?: { object?: { id?: string } };
};

let event: StripeEvent;
try {
  event = JSON.parse(body) as StripeEvent;
} catch {
  respond("400 Bad Request", "Body was not JSON");
}

if (event.type !== "checkout.session.completed") {
  console.error(`Ignoring event ${event.id ?? "?"} of type ${event.type ?? "?"}`);
  respond("200 OK", "ignored");
}

const sessionId = event.data?.object?.id;
if (!sessionId) respond("400 Bad Request", "Event had no session id");

// The event body is unauthenticated, so it is treated as a hint only: every field written below
// comes from re-reading the session through the authenticated Stripe API.
const lookup = await fetch(
  `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=line_items`,
);
const lookupText = await lookup.text();
if (!lookup.ok) {
  console.error(`Stripe ${lookup.status} retrieving ${sessionId}: ${lookupText}`);
  process.exit(1);
}

type Session = {
  id: string;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  payment_intent: string | null;
  customer_details: {
    email: string | null;
    name: string | null;
    address: Record<string, string | null> | null;
  } | null;
  shipping_details: { name: string | null; address: Record<string, string | null> | null } | null;
  shipping_cost: { shipping_rate: string | null; amount_total: number | null } | null;
  metadata: Record<string, string> | null;
  line_items?: {
    data: {
      quantity: number | null;
      amount_total: number;
      price: { unit_amount: number | null; product: string } | null;
      description: string;
    }[];
  };
};

const session = JSON.parse(lookupText) as Session;

if (session.payment_status !== "paid") {
  console.error(`Session ${session.id} is ${session.payment_status}, not recording`);
  respond("200 OK", "unpaid");
}

const cart = (() => {
  try {
    const parsed = JSON.parse(session.metadata?.cart ?? "{}") as Record<string, unknown>;
    return Object.entries(parsed).flatMap(([variantId, quantity]) => {
      const count = Number(quantity);
      return Number.isInteger(count) && count > 0 ? [[variantId, count] as const] : [];
    });
  } catch {
    return [];
  }
})();

const db = new Database("/storage/store/store.db");

const already = db
  .query<{ session_id: string }, [string]>(`SELECT session_id FROM orders WHERE session_id = ?`)
  .get(session.id);

if (already) {
  db.close();
  console.error(`Session ${session.id} already recorded`);
  respond("200 OK", "duplicate");
}

const variantNames = new Map(
  db
    .query<{ id: string; label: string; color_name: string; name: string; price_cents: number }, []>(
      `SELECT v.id, v.label, v.color_name, p.name, v.price_cents
       FROM variants v JOIN products p ON p.id = v.product_id`,
    )
    .all()
    .map((row) => [row.id, row]),
);

const address = session.shipping_details?.address ?? session.customer_details?.address ?? null;

const insertOrder = db.prepare(`
  INSERT INTO orders (session_id, payment_intent, email, customer_name, address, amount_total,
                      currency, shipping_label, status, created_at)
  VALUES ($session, $intent, $email, $name, $address, $amount, $currency, $shipping, 'paid', $created)
`);

const insertItem = db.prepare(`
  INSERT INTO order_items (session_id, variant_id, product_name, variant_label, quantity, unit_amount)
  VALUES ($session, $variant, $product, $label, $quantity, $amount)
`);

const record = db.transaction(() => {
  insertOrder.run({
    $session: session.id,
    $intent: session.payment_intent,
    $email: session.customer_details?.email ?? null,
    $name: session.shipping_details?.name ?? session.customer_details?.name ?? null,
    $address: address ? JSON.stringify(address) : null,
    $amount: session.amount_total ?? 0,
    $currency: session.currency ?? "usd",
    $shipping: session.shipping_cost?.amount_total != null ? String(session.shipping_cost.amount_total) : null,
    $created: new Date().toISOString(),
  });

  if (cart.length > 0) {
    for (const [variantId, quantity] of cart) {
      const variant = variantNames.get(variantId);
      insertItem.run({
        $session: session.id,
        $variant: variantId,
        $product: variant?.name ?? "Unknown product",
        $label: variant ? `${variant.color_name} · ${variant.label}` : "—",
        $quantity: quantity,
        $amount: variant?.price_cents ?? 0,
      });
    }
  } else {
    for (const item of session.line_items?.data ?? []) {
      insertItem.run({
        $session: session.id,
        $variant: "unmapped",
        $product: item.description,
        $label: "—",
        $quantity: item.quantity ?? 1,
        $amount: item.price?.unit_amount ?? 0,
      });
    }
    console.error(
      `Session ${session.id} had no cart metadata; its lines cannot be mapped to Printful variants`,
    );
  }
});

record();
db.close();

// Printful downloads print files over HTTP, so the fulfilment step is told which host this request
// arrived on. Validation of the value happens there.
const requestedHost = /^host:\s*(.+)$/im.exec(raw)?.[1]?.trim() ?? "";

console.error(
  `Recorded order ${session.id}: ${session.amount_total} ${session.currency} for ${session.customer_details?.email ?? "unknown email"}`,
);
respond("200 OK", "recorded", { sessionId: session.id, origin: `https://${requestedHost}` });
