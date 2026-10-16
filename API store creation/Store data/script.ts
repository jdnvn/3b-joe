import { Database } from "bun:sqlite";

const raw = await Bun.stdin.text();
const requestLine = raw.slice(0, raw.indexOf("\r\n"));
const [, target = "/"] = requestLine.split(" ");
const url = new URL(target, "http://store.local");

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

const dbPath = "/storage/store/store.db";

if (!(await Bun.file(dbPath).exists())) {
  respond("503 Service Unavailable", {
    error: "Catalogue database not initialised — run the Seed catalogue step first",
  });
}

const db = new Database(dbPath, { readonly: true });

const orderId = url.searchParams.get("order");

if (orderId) {
  const order = db
    .query<
      {
        session_id: string;
        customer_name: string | null;
        amount_total: number;
        currency: string;
        shipping_label: string | null;
        status: string;
        tracking: string | null;
        created_at: string;
      },
      [string]
    >(
      `SELECT session_id, customer_name, amount_total, currency, shipping_label, status, tracking, created_at
       FROM orders WHERE session_id = ?`,
    )
    .get(orderId);

  if (!order) respond("404 Not Found", { error: "No order recorded for that session yet" });

  const items = db
    .query<{ product_name: string; variant_label: string; quantity: number; unit_amount: number }, [string]>(
      `SELECT product_name, variant_label, quantity, unit_amount
       FROM order_items WHERE session_id = ? ORDER BY id`,
    )
    .all(orderId);

  respond("200 OK", { order: { ...order, items } });
}

const products = db
  .query<
    {
      id: string;
      name: string;
      tagline: string;
      description: string;
      price_cents: number;
      accent: string;
      motif: string;
    },
    []
  >(
    `SELECT id, name, tagline, description, price_cents, accent, motif
     FROM products WHERE active = 1 ORDER BY position`,
  )
  .all();

const variants = db
  .query<{ id: string; product_id: string; label: string; stock: number }, []>(
    `SELECT id, product_id, label, stock FROM variants ORDER BY product_id, position`,
  )
  .all();

db.close();

respond("200 OK", {
  freeShippingThreshold: 7500,
  currency: "usd",
  products: products.map((product) => ({
    ...product,
    variants: variants
      .filter((variant) => variant.product_id === product.id)
      .map(({ id, label, stock }) => ({ id, label, stock })),
  })),
});
