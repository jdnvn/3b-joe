import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";

mkdirSync("/storage/store", { recursive: true });
const db = new Database("/storage/store/store.db");
db.exec("PRAGMA journal_mode = DELETE");

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    description TEXT NOT NULL,
    price_cents INTEGER NOT NULL,
    accent TEXT NOT NULL,
    motif TEXT NOT NULL,
    position INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS variants (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id),
    label TEXT NOT NULL,
    sku TEXT NOT NULL UNIQUE,
    stock INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    session_id TEXT PRIMARY KEY,
    payment_intent TEXT,
    email TEXT,
    customer_name TEXT,
    address TEXT,
    amount_total INTEGER NOT NULL,
    currency TEXT NOT NULL,
    shipping_label TEXT,
    status TEXT NOT NULL DEFAULT 'paid',
    tracking TEXT,
    created_at TEXT NOT NULL,
    fulfilled_at TEXT
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES orders(session_id),
    variant_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    variant_label TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_amount INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS order_items_session ON order_items(session_id);
  CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at DESC);
`);

type Seed = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  price: number;
  accent: string;
  motif: string;
  variants: [label: string, stock: number][];
};

const CATALOGUE: Seed[] = [
  {
    id: "tee-mono",
    name: "Monospace Tee",
    tagline: "Fixed width, fixed opinions",
    description:
      "Heavyweight 240gsm combed cotton, tubular knit so it keeps its shape after the twentieth wash. Chest print in a single ink, screen-printed rather than transferred.",
    price: 3200,
    accent: "#1d4ed8",
    motif: "grid",
    variants: [
      ["S", 12],
      ["M", 24],
      ["L", 24],
      ["XL", 16],
      ["2XL", 8],
    ],
  },
  {
    id: "hoodie-terminal",
    name: "Terminal Hoodie",
    tagline: "For the hours after midnight",
    description:
      "400gsm brushed-back fleece, double-lined hood, no drawcord tips to lose. Cut boxy on purpose. Prints on the left chest and one line down the right sleeve.",
    price: 6800,
    accent: "#111111",
    motif: "bars",
    variants: [
      ["S", 6],
      ["M", 14],
      ["L", 14],
      ["XL", 10],
      ["2XL", 4],
    ],
  },
  {
    id: "cap-semicolon",
    name: "Semicolon Cap",
    tagline: "Optional, but you'll want it",
    description:
      "Unstructured six-panel in washed cotton twill with a brass slider. Low crown, pre-curved brim, embroidered mark above the seam.",
    price: 2800,
    accent: "#c2410c",
    motif: "arc",
    variants: [["One size", 30]],
  },
  {
    id: "mug-deploy",
    name: "04:00 Deploy Mug",
    tagline: "Ships on Friday anyway",
    description:
      "350ml stoneware with a matte exterior and a glossy glaze inside, so the print survives the dishwasher. Heavy base, thick handle.",
    price: 1800,
    accent: "#0f766e",
    motif: "dots",
    variants: [["One size", 40]],
  },
  {
    id: "socks-tab",
    name: "Tabs Socks",
    tagline: "Two of them, never four",
    description:
      "Combed cotton crew socks with a ribbed cuff that actually stays up. Knitted stripe at the toe, wordmark on the arch.",
    price: 1400,
    accent: "#7c3aed",
    motif: "dashes",
    variants: [
      ["S/M", 20],
      ["L/XL", 20],
    ],
  },
  {
    id: "stickers-pack",
    name: "Sticker Pack",
    tagline: "Eight of them, matte vinyl",
    description:
      "Die-cut matte vinyl, UV laminated, rated for laptops, water bottles and the outside of a hard case. Eight designs per pack.",
    price: 800,
    accent: "#be123c",
    motif: "slash",
    variants: [["One size", 100]],
  },
];

const upsertProduct = db.prepare(`
  INSERT INTO products (id, name, tagline, description, price_cents, accent, motif, position, active)
  VALUES ($id, $name, $tagline, $description, $price, $accent, $motif, $position, 1)
  ON CONFLICT(id) DO UPDATE SET
    name = $name, tagline = $tagline, description = $description,
    price_cents = $price, accent = $accent, motif = $motif, position = $position
`);

const upsertVariant = db.prepare(`
  INSERT INTO variants (id, product_id, label, sku, stock, position)
  VALUES ($id, $product, $label, $sku, $stock, $position)
  ON CONFLICT(id) DO UPDATE SET label = $label, position = $position
`);

const seed = db.transaction(() => {
  CATALOGUE.forEach((product, index) => {
    upsertProduct.run({
      $id: product.id,
      $name: product.name,
      $tagline: product.tagline,
      $description: product.description,
      $price: product.price,
      $accent: product.accent,
      $motif: product.motif,
      $position: index,
    });

    product.variants.forEach(([label, stock], variantIndex) => {
      const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      upsertVariant.run({
        $id: `${product.id}:${slug}`,
        $product: product.id,
        $label: label,
        $sku: `${product.id.toUpperCase().replace(/-/g, "")}-${slug.toUpperCase()}`,
        $stock: stock,
        $position: variantIndex,
      });
    });
  });
});

seed();

const counts = db
  .query<{ products: number; variants: number; units: number }, []>(
    `SELECT
       (SELECT COUNT(*) FROM products) AS products,
       (SELECT COUNT(*) FROM variants) AS variants,
       (SELECT COALESCE(SUM(stock), 0) FROM variants) AS units`,
  )
  .get()!;

db.close();

console.error(
  `Catalogue ready: ${counts.products} products, ${counts.variants} variants, ${counts.units} units in stock`,
);
console.log(JSON.stringify(counts));
