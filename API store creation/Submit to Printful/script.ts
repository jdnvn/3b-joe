import { Database } from "bun:sqlite";
import { createHash } from "node:crypto";

// The numeric id of the Printful store that fulfils these orders — Settings → Stores in the
// Printful dashboard. Not a secret; the token supplies the authentication.
const STORE_ID = "18574254";

const PLACEMENT = "front";
const TECHNIQUE = "dtg";
const CONFIRM = true;

type Trigger = { sessionId?: string; resubmit?: boolean; origin?: string };

const raw = (await Bun.stdin.text()).trim();

// Record order's stdout doubles as Stripe's HTTP response, so the trigger may arrive wrapped in
// response headers. Admin actions sends bare JSON.
function parseTrigger(): Trigger {
  if (!raw) return {};
  const separator = /\r?\n\r?\n/.exec(raw);
  const body = raw.startsWith("HTTP/") && separator ? raw.slice(separator.index + separator[0].length) : raw;
  try {
    return JSON.parse(body) as Trigger;
  } catch {
    return {};
  }
}

const trigger = parseTrigger();
if (!trigger.sessionId) {
  console.error("No sessionId in input — nothing to fulfil");
  process.exit(0);
}

const sessionId = trigger.sessionId;

const db = new Database("/storage/store/store.db");

type OrderRow = {
  session_id: string;
  email: string | null;
  customer_name: string | null;
  address: string | null;
  printful_order_id: string | null;
};

const order = db
  .query<OrderRow, [string]>(
    `SELECT session_id, email, customer_name, address, printful_order_id
     FROM orders WHERE session_id = ?`,
  )
  .get(sessionId);

if (!order) {
  db.close();
  console.error(`No recorded order for ${sessionId}`);
  process.exit(1);
}

if (order.printful_order_id && !trigger.resubmit) {
  db.close();
  console.error(`${sessionId} is already Printful order ${order.printful_order_id}`);
  console.log(JSON.stringify({ sessionId, printfulOrderId: order.printful_order_id, status: "already-submitted" }));
  process.exit(0);
}

const items = db
  .query<
    {
      variant_id: string;
      quantity: number;
      product_name: string;
      variant_label: string;
      printful_variant_id: number | null;
      print_design: string | null;
      print_digest: string | null;
    },
    [string]
  >(
    `SELECT i.variant_id, i.quantity, i.product_name, i.variant_label,
            v.printful_variant_id, v.print_design, v.print_digest
     FROM order_items i
     LEFT JOIN variants v ON v.id = i.variant_id
     WHERE i.session_id = ? ORDER BY i.id`,
  )
  .all(sessionId);

function markFailed(reason: string): never {
  db.prepare(
    `UPDATE orders SET printful_status = 'failed', printful_error = $error, printful_synced_at = $now
     WHERE session_id = $session`,
  ).run({ $error: reason.slice(0, 500), $now: new Date().toISOString(), $session: sessionId });
  db.close();
  console.error(`Could not submit ${sessionId} to Printful: ${reason}`);
  process.exit(1);
}

if (items.length === 0) markFailed("The order has no line items");

const unmapped = items.filter(
  (item) => !item.printful_variant_id || !item.print_design || !item.print_digest,
);
if (unmapped.length > 0) {
  markFailed(`Not printable: ${unmapped.map((item) => item.variant_id).join(", ")}`);
}

const address = (() => {
  try {
    return JSON.parse(order.address ?? "null") as Record<string, string | null> | null;
  } catch {
    return null;
  }
})();

if (!address?.line1 || !address.city || !address.country) {
  markFailed("The order has no usable shipping address");
}

const branch = process.env._3B_BRANCH_ID ?? "";

// Printful downloads the artwork itself, so the URL has to be absolute. The caller passes the host
// the request arrived on; only 3B hosts are honoured, since a client can put anything in Host.
const DEFAULT_ORIGIN = "https://joe.original.3b.run";
const origin = /^https:\/\/[a-z0-9.-]+\.(3b\.live|3b\.run)$/i.test(trigger.origin ?? "")
  ? trigger.origin!
  : DEFAULT_ORIGIN;

function printFileUrl(design: string, digest: string) {
  const url = new URL("/store-print-file", origin);
  url.searchParams.set("design", design);
  url.searchParams.set("v", digest);
  if (branch) url.searchParams.set("branch", branch);
  return url.toString();
}

// Printful caps external_id at 32 characters — shorter than a Stripe session id — and reserves one
// permanently, even for an order that was deleted, so no two attempts can send the same value. Each
// attempt therefore gets a fresh suffix on a stable hash of the session, which keeps the order
// traceable; duplicate submission is prevented by the printful_order_id check above, which runs as
// this step's exclusive write on the store volume.
const externalId = `pf${createHash("sha256").update(sessionId).digest("hex").slice(0, 16)}-${Date.now().toString(36)}`;

const payload = {
  external_id: externalId,
  shipping: "STANDARD",
  recipient: {
    name: order.customer_name ?? "Customer",
    address1: address.line1,
    address2: address.line2 ?? undefined,
    city: address.city,
    state_code: address.state ?? undefined,
    country_code: address.country,
    zip: address.postal_code ?? undefined,
    email: order.email ?? undefined,
  },
  order_items: items.map((item) => ({
    source: "catalog",
    catalog_variant_id: item.printful_variant_id,
    quantity: item.quantity,
    name: `${item.product_name} — ${item.variant_label}`,
    placements: [
      {
        placement: PLACEMENT,
        technique: TECHNIQUE,
        layers: [
          { type: "file", url: printFileUrl(item.print_design!, item.print_digest!) },
        ],
      },
    ],
  })),
};

// Every order endpoint is scoped to one store. A store-scoped token resolves it implicitly, but the
// tokens Printful issues today do not, so the id is configured above and sent explicitly.
async function printful(path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.printful.com${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-PF-Store-Id": STORE_ID,
      ...(init.headers ?? {}),
    },
  });
  return { response, text: await response.text() };
}

if (!STORE_ID) {
  markFailed(
    "No Printful store id is configured. Set STORE_ID at the top of this step to the numeric id of the store shown in the Printful dashboard under Settings → Stores.",
  );
}

const created = await printful("/v2/orders", { method: "POST", body: JSON.stringify(payload) });
if (!created.response.ok) markFailed(`Printful ${created.response.status}: ${created.text}`);

const draft = JSON.parse(created.text) as { data?: { id?: number; status?: string } };
const printfulOrderId = draft.data?.id;
if (!printfulOrderId) markFailed(`Printful returned no order id: ${created.text}`);

function record(status: string) {
  db.prepare(
    `UPDATE orders SET printful_order_id = $id, printful_status = $status, printful_error = NULL,
                       printful_synced_at = $now
     WHERE session_id = $session`,
  ).run({
    $id: String(printfulOrderId),
    $status: status,
    $now: new Date().toISOString(),
    $session: sessionId,
  });
}

// The order exists now, so the id is stored before confirmation is attempted — otherwise a failure
// here would leave a real Printful draft that this workflow has no record of.
record(draft.data?.status ?? "draft");

let status = draft.data?.status ?? "draft";

// Printful accepts an order and silently drops a placement whose artwork it cannot download,
// leaving a blank garment that costs the same to ship. So the draft is read back and every line is
// checked for its print file before anything is confirmed.
const placed = await printful(`/v2/orders/${printfulOrderId}/order-items`);
if (!placed.response.ok) {
  markFailed(
    `Printful order ${printfulOrderId} was created but its items could not be read back (${placed.response.status}): ${placed.text}`,
  );
}

const lines = (JSON.parse(placed.text) as { data?: { id: number; placements?: unknown[] }[] }).data ?? [];
const blank = lines.filter((line) => !line.placements || line.placements.length === 0);

if (blank.length > 0 || lines.length !== items.length) {
  const discarded = await printful(`/v2/orders/${printfulOrderId}`, { method: "DELETE" });
  markFailed(
    `Printful accepted order ${printfulOrderId} without artwork on ${blank.length || items.length} of ${items.length} lines — it could not download the print files from ${origin}/store-print-file. ` +
      `That route must be reachable by Printful, which means published (draft branches require authentication). The empty draft was ${
        discarded.response.ok ? "deleted" : "left in place — delete it in the dashboard"
      }.`,
  );
}

if (CONFIRM) {
  // v2 cannot create a confirmed order: Printful costs the draft asynchronously and refuses
  // confirmation until that finishes.
  let ready = false;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await Bun.sleep(attempt === 0 ? 1000 : 2000);
    const check = await printful(`/v2/orders/${printfulOrderId}`);
    if (!check.response.ok) continue;
    const state = JSON.parse(check.text) as {
      data?: { status?: string; costs?: { calculation_status?: string } };
    };
    status = state.data?.status ?? status;
    const calculation = state.data?.costs?.calculation_status;
    if (calculation === "done" || calculation === "calculated") {
      ready = true;
      break;
    }
    if (calculation === "failed") {
      markFailed(`Printful could not cost order ${printfulOrderId}: ${check.text}`);
    }
  }

  if (!ready) {
    markFailed(
      `Printful order ${printfulOrderId} was created but its costs were still calculating, so it is unconfirmed. Confirm it in the dashboard or resubmit.`,
    );
  }

  const confirmed = await printful(`/v2/orders/${printfulOrderId}/confirmation`, { method: "POST" });
  if (!confirmed.response.ok) {
    markFailed(
      `Printful order ${printfulOrderId} was created but not confirmed (${confirmed.response.status}): ${confirmed.text}`,
    );
  }
  status =
    (JSON.parse(confirmed.text) as { data?: { status?: string } }).data?.status ?? "confirmed";
}

record(status);
db.close();

console.error(
  `Printful order ${printfulOrderId} (${status}) created for ${sessionId} — ${items.length} lines`,
);
console.log(JSON.stringify({ sessionId, printfulOrderId, status }));
