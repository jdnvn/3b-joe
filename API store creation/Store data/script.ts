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

const db = new Database("/storage/store/store.db", { readonly: true });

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
      garment: string;
      print_design: string;
      print_digest: string;
    },
    []
  >(
    `SELECT id, name, tagline, description, price_cents, accent, garment, print_design, print_digest
     FROM products WHERE active = 1 ORDER BY position`,
  )
  .all();

const variants = db
  .query<
    {
      id: string;
      product_id: string;
      label: string;
      available: number;
      price_cents: number;
      color_name: string;
      color_hex: string;
      ink_hex: string;
    },
    []
  >(
    `SELECT id, product_id, label, available, price_cents, color_name, color_hex, ink_hex
     FROM variants
     WHERE printful_variant_id IS NOT NULL ORDER BY product_id, position`,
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
      .map(({ id, label, available, price_cents, color_name, color_hex, ink_hex }) => ({
        id,
        label,
        available: available === 1,
        price_cents,
        color_name,
        color_hex,
        ink_hex,
      })),
  })),
});
