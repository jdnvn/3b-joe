import { Database } from "bun:sqlite";

const raw = await Bun.stdin.text();
const requestLine = raw.slice(0, raw.indexOf("\r\n"));
const [method = "GET"] = requestLine.split(" ");
const separator = raw.indexOf("\r\n\r\n");
const body = separator === -1 ? "" : raw.slice(separator + 4);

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

const db = new Database("/storage/store/store.db");

type OrderRow = {
  session_id: string;
  email: string | null;
  customer_name: string | null;
  address: string | null;
  amount_total: number;
  currency: string;
  status: string;
  tracking: string | null;
  created_at: string;
  fulfilled_at: string | null;
  printful_order_id: string | null;
  printful_status: string | null;
  printful_error: string | null;
  printful_synced_at: string | null;
};

function snapshot() {
  const orders = db
    .query<OrderRow, []>(
      `SELECT session_id, email, customer_name, address, amount_total, currency, status,
              tracking, created_at, fulfilled_at, printful_order_id, printful_status,
              printful_error, printful_synced_at
       FROM orders ORDER BY created_at DESC LIMIT 200`,
    )
    .all();

  const items = db
    .query<
      {
        session_id: string;
        product_name: string;
        variant_label: string;
        quantity: number;
        unit_amount: number;
      },
      []
    >(
      `SELECT session_id, product_name, variant_label, quantity, unit_amount
       FROM order_items ORDER BY id`,
    )
    .all();

  const catalogue = db
    .query<
      {
        id: string;
        label: string;
        sku: string;
        available: number;
        price_cents: number;
        printful_variant_id: number | null;
        product: string;
      },
      []
    >(
      `SELECT v.id, v.label, v.sku, v.available, v.price_cents, v.printful_variant_id,
              p.name AS product
       FROM variants v JOIN products p ON p.id = v.product_id
       WHERE p.active = 1
       ORDER BY p.position, v.position`,
    )
    .all();

  const totals = db
    .query<{ revenue: number; paid: number; printing: number; failed: number }, []>(
      `SELECT COALESCE(SUM(amount_total), 0) AS revenue,
              COUNT(*) AS paid,
              COALESCE(SUM(CASE WHEN printful_order_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS printing,
              COALESCE(SUM(CASE WHEN printful_status = 'failed' OR printful_order_id IS NULL
                                THEN 1 ELSE 0 END), 0) AS failed
       FROM orders`,
    )
    .get()!;

  return {
    totals,
    catalogue,
    orders: orders.map((order) => ({
      ...order,
      address: order.address ? (JSON.parse(order.address) as Record<string, string | null>) : null,
      items: items.filter((item) => item.session_id === order.session_id),
    })),
  };
}

if (method === "GET") {
  const payload = snapshot();
  db.close();
  respond("200 OK", payload);
}

if (method !== "POST") {
  db.close();
  respond("405 Method Not Allowed", { error: "Use GET or POST" });
}

let action: {
  action?: string;
  sessionId?: string;
  tracking?: string;
  variantId?: string;
  available?: boolean;
};
try {
  action = JSON.parse(body || "{}");
} catch {
  db.close();
  respond("400 Bad Request", { error: "Body must be JSON" });
}

const actor = /^x-3b-authenticated-email:\s*(.+)$/im.exec(raw)?.[1]?.trim() ?? "unknown";
const host = /^host:\s*(.+)$/im.exec(raw)?.[1]?.trim() ?? "";

if (action.action === "fulfil") {
  if (!action.sessionId) {
    db.close();
    respond("400 Bad Request", { error: "sessionId is required" });
  }
  const changes = db
    .prepare(
      `UPDATE orders SET status = 'fulfilled', fulfilled_at = $now, tracking = $tracking
       WHERE session_id = $session AND status = 'paid'`,
    )
    .run({
      $now: new Date().toISOString(),
      $tracking: action.tracking?.trim() || null,
      $session: action.sessionId,
    });

  if (changes.changes === 0) {
    db.close();
    respond("409 Conflict", { error: "Order is not awaiting fulfilment" });
  }
  console.error(`${actor} marked ${action.sessionId} fulfilled`);
} else if (action.action === "availability") {
  if (!action.variantId || typeof action.available !== "boolean") {
    db.close();
    respond("400 Bad Request", { error: "variantId and a boolean available are required" });
  }
  const changes = db
    .prepare(`UPDATE variants SET available = $available WHERE id = $variant`)
    .run({ $available: action.available ? 1 : 0, $variant: action.variantId });

  if (changes.changes === 0) {
    db.close();
    respond("404 Not Found", { error: "No such variant" });
  }
  console.error(`${actor} set ${action.variantId} available=${action.available}`);
} else if (action.action === "resubmit") {
  const order = db
    .query<{ session_id: string }, [string]>(`SELECT session_id FROM orders WHERE session_id = ?`)
    .get(action.sessionId ?? "");
  if (!order) {
    db.close();
    respond("404 Not Found", { error: "No such order" });
  }
  db.prepare(
    `UPDATE orders SET printful_status = 'submitting', printful_error = NULL WHERE session_id = ?`,
  ).run(order.session_id);
  console.error(`${actor} asked for ${order.session_id} to be resubmitted to Printful`);

  // Submit to Printful is linked downstream and reads these fields out of this response body.
  const payload = snapshot();
  db.close();
  respond("200 OK", {
    ...payload,
    sessionId: order.session_id,
    resubmit: true,
    origin: `https://${host}`,
  });
} else {
  db.close();
  respond("400 Bad Request", {
    error: "action must be 'fulfil', 'availability' or 'resubmit'",
  });
}

const payload = snapshot();
db.close();
respond("200 OK", payload);
