import { Database } from "bun:sqlite";
import { mkdirSync, readFileSync } from "node:fs";

const BASE_GARMENT = "Unisex Staple T-Shirt | Bella + Canvas 3001";
const PRICES = { S: 3200, M: 3200, L: 3200, XL: 3200, "2XL": 3400 } as const;

type Size = keyof typeof PRICES;
type Color = {
  id: string;
  name: string;
  hex: string;
  variants: Record<Size, number>;
};

type Seed = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  design: string;
  defaultColor: string;
};

const variants = (S: number, M: number, L: number, XL: number, XXL: number) => ({
  S,
  M,
  L,
  XL,
  "2XL": XXL,
});

const COLORS: Color[] = [
  { id: "teal", name: "Heather Deep Teal", hex: "#315e62", variants: variants(8481, 8482, 8483, 8484, 8485) },
  { id: "navy", name: "Navy", hex: "#18243d", variants: variants(4111, 4112, 4113, 4114, 4115) },
  { id: "military", name: "Military Green", hex: "#59624c", variants: variants(17203, 17204, 17205, 17206, 17209) },
  { id: "berry", name: "Berry", hex: "#9b3458", variants: variants(4041, 4042, 4043, 4044, 4045) },
  { id: "mauve", name: "Heather Mauve", hex: "#a87583", variants: variants(18635, 18636, 18637, 18638, 18639) },
  { id: "asphalt", name: "Asphalt", hex: "#55565a", variants: variants(4031, 4032, 4033, 4034, 4035) },
];

// Descriptions never name a garment colour — colour is the shopper's choice, so the copy would
// contradict the picker.
const CATALOGUE: Seed[] = [
  {
    id: "tee-forget-code-exists",
    name: "forget that the code even exists",
    tagline: "The original vibe-coding line",
    description:
      "Karpathy's phrase, reduced to one small chest line. Combed ring-spun cotton, side-seamed, retail fit.",
    design: "forget-code-exists",
    defaultColor: "teal",
  },
  {
    id: "tee-read-the-code",
    name: "i read the code",
    tagline: "One half of the argument",
    description:
      "For the side that still opens the diff. Sold alongside its opposite — pick the one you can defend.",
    design: "read-the-code",
    defaultColor: "navy",
  },
  {
    id: "tee-dont-read-the-code",
    name: "i don't read the code",
    tagline: "The other half of the argument",
    description:
      "For the side that ships the agent's output as-is. The counterpart to 'I Read The Code' — buy both and start a fight.",
    design: "dont-read-the-code",
    defaultColor: "teal",
  },
  {
    id: "tee-just-use-postgres",
    name: "just use postgres",
    tagline: "The monthly Hacker News thread",
    description:
      "The recurring title, recommendation, and argument. No database diagram, no logo — just the phrase.",
    design: "just-use-postgres",
    defaultColor: "military",
  },
  {
    id: "tee-rewrite-rust",
    name: "rewrite it in rust",
    tagline: "RIIR",
    description:
      "A recurring Hacker News title and the established reply to software written in any other language.",
    design: "rewrite-rust",
    defaultColor: "berry",
  },
  {
    id: "tee-hello-world",
    name: "you had me at hello world",
    tagline: "First program, last pickup line",
    description:
      "The programming pun that earned its place by surviving every language and every generation.",
    design: "hello-world",
    defaultColor: "asphalt",
  },
  {
    id: "tee-meat-proxy",
    name: "meat proxy",
    tagline: "Coined August 2026",
    description:
      "Niklas Gruhn's term for the person who relays model output to their team without reading it. Reached the Hacker News front page twice in a week.",
    design: "meat-proxy",
    defaultColor: "berry",
  },
  {
    id: "tee-skip-permissions",
    name: "--dangerously-skip-permissions",
    tagline: "YOLO mode",
    description:
      "The flag nobody types out and everybody nicknamed. Reads as pure configuration — only the people who have run it will react.",
    design: "skip-permissions",
    defaultColor: "navy",
  },
  {
    id: "tee-agent-wrangler",
    name: "agent wrangler",
    tagline: "Job title, unofficial",
    description:
      "For whoever keeps several agents and more worktrees pointed in roughly the same direction.",
    design: "agent-wrangler",
    defaultColor: "military",
  },
  {
    id: "tee-agent-follow-up",
    name: "my agent will follow up",
    tagline: "The new deflection",
    description:
      "Corporate deferral, updated for the agent era. Technically true, impossible to disprove, and it buys you the afternoon.",
    design: "agent-follow-up",
    defaultColor: "mauve",
  },
  {
    id: "tee-just-build-things",
    name: "you can just build things",
    tagline: "Permission, granted",
    description:
      "The builder's version of 'you can just do things' — the reminder that the thing you keep planning is a weekend away.",
    design: "just-build-things",
    defaultColor: "teal",
  },
];

type Manifest = {
  files: {
    id: string;
    design: string;
    garment: string;
    garment_hex: string;
    ink: string;
    sha256: string;
  }[];
};

let manifest: Manifest;
try {
  manifest = JSON.parse(readFileSync("/storage/printfiles/manifest.json", "utf8")) as Manifest;
} catch {
  console.error(
    "No print-file manifest found — run the 'Design files' step first so the artwork exists before the catalogue points at it.",
  );
  process.exit(1);
}

// Design files owns the ink palette and emits one file per design/colour pair. This step owns the
// Printful variant ids. The colour id is the shared contract, so every pair is checked here and a
// mismatch fails the seed rather than silently selling a garment with no artwork.
const artwork = new Map(manifest.files.map((entry) => [`${entry.design}:${entry.garment}`, entry]));

const problems: string[] = [];
for (const product of CATALOGUE) {
  for (const color of COLORS) {
    const file = artwork.get(`${product.design}:${color.id}`);
    if (!file) {
      problems.push(`no artwork for ${product.design} in ${color.id}`);
      continue;
    }
    if (file.garment_hex.toLowerCase() !== color.hex.toLowerCase()) {
      problems.push(
        `${color.id} is ${color.hex} here but ${file.garment_hex} in the print library`,
      );
    }
  }
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}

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

function addColumn(table: string, column: string, definition: string) {
  const existing = db.query<{ name: string }, []>(`PRAGMA table_info(${table})`).all();
  if (!existing.some((row) => row.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

addColumn("products", "garment", "TEXT NOT NULL DEFAULT ''");
addColumn("products", "print_design", "TEXT NOT NULL DEFAULT ''");
addColumn("products", "print_digest", "TEXT NOT NULL DEFAULT ''");
addColumn("variants", "printful_variant_id", "INTEGER");
addColumn("variants", "available", "INTEGER NOT NULL DEFAULT 1");
addColumn("variants", "price_cents", "INTEGER NOT NULL DEFAULT 0");
addColumn("variants", "color_name", "TEXT NOT NULL DEFAULT ''");
addColumn("variants", "color_hex", "TEXT NOT NULL DEFAULT '#000000'");
addColumn("variants", "ink_hex", "TEXT NOT NULL DEFAULT '#ffffff'");
addColumn("variants", "print_design", "TEXT NOT NULL DEFAULT ''");
addColumn("variants", "print_digest", "TEXT NOT NULL DEFAULT ''");
addColumn("orders", "printful_order_id", "TEXT");
addColumn("orders", "printful_status", "TEXT");
addColumn("orders", "printful_error", "TEXT");
addColumn("orders", "printful_synced_at", "TEXT");

const upsertProduct = db.prepare(`
  INSERT INTO products (id, name, tagline, description, price_cents, accent, motif, position,
                        active, garment, print_design, print_digest)
  VALUES ($id, $name, $tagline, $description, $price, $accent, $design, $position, 1,
          $garment, $design, $digest)
  ON CONFLICT(id) DO UPDATE SET
    name = $name, tagline = $tagline, description = $description, price_cents = $price,
    accent = $accent, motif = $design, position = $position, active = 1,
    garment = $garment, print_design = $design, print_digest = $digest
`);

const upsertVariant = db.prepare(`
  INSERT INTO variants (id, product_id, label, sku, stock, position, printful_variant_id,
                        available, price_cents, color_name, color_hex, ink_hex,
                        print_design, print_digest)
  VALUES ($id, $product, $label, $sku, 0, $position, $printful, 1, $price, $colorName, $colorHex,
          $inkHex, $printDesign, $printDigest)
  ON CONFLICT(id) DO UPDATE SET
    label = $label, position = $position, printful_variant_id = $printful,
    price_cents = $price, color_name = $colorName, color_hex = $colorHex, ink_hex = $inkHex,
    print_design = $printDesign, print_digest = $printDigest
`);

const seed = db.transaction(() => {
  // Anything no longer in this file stops being sold rather than being deleted, so historic order
  // items keep resolving to a product name.
  db.prepare(
    `UPDATE products SET active = 0 WHERE id NOT IN (${CATALOGUE.map(() => "?").join(", ")})`,
  ).run(...CATALOGUE.map((product) => product.id));

  // Variant ids are an internal catalogue contract. Retired ids can be removed safely because
  // order_items preserve the purchased product and variant labels as plain text.
  const currentVariantIds = CATALOGUE.flatMap((product) =>
    COLORS.flatMap((color) =>
      (Object.keys(PRICES) as Size[]).map(
        (size) => `${product.id}:${color.id}:${size.toLowerCase()}`,
      ),
    ),
  );
  db.prepare(
    `DELETE FROM variants WHERE id NOT IN (${currentVariantIds.map(() => "?").join(", ")})`,
  ).run(...currentVariantIds);

  CATALOGUE.forEach((product, index) => {
    const defaultColor = COLORS.find((color) => color.id === product.defaultColor) ?? COLORS[0];
    const defaultArtwork = artwork.get(`${product.design}:${defaultColor.id}`)!;
    upsertProduct.run({
      $id: product.id,
      $name: product.name,
      $tagline: product.tagline,
      $description: product.description,
      $price: PRICES.S,
      $accent: defaultColor.hex,
      $design: product.design,
      $digest: defaultArtwork.sha256,
      $garment: BASE_GARMENT,
      $position: index,
    });

    COLORS.forEach((color, colorIndex) => {
      const file = artwork.get(`${product.design}:${color.id}`)!;
      (Object.keys(PRICES) as Size[]).forEach((size, sizeIndex) => {
        upsertVariant.run({
          $id: `${product.id}:${color.id}:${size.toLowerCase()}`,
          $product: product.id,
          $label: size,
          $sku: `${product.id.toUpperCase().replace(/-/g, "")}-${color.id.toUpperCase()}-${size}`,
          $position: colorIndex * 10 + sizeIndex,
          $printful: color.variants[size],
          $price: PRICES[size],
          $colorName: color.name,
          $colorHex: color.hex,
          $inkHex: file.ink,
          $printDesign: file.id,
          $printDigest: file.sha256,
        });
      });
    });
  });
});

seed();

const counts = db
  .query<{ products: number; variants: number; mapped: number }, []>(
    `SELECT
       (SELECT COUNT(*) FROM products WHERE active = 1) AS products,
       (SELECT COUNT(*) FROM variants v JOIN products p ON p.id = v.product_id
         WHERE p.active = 1) AS variants,
       (SELECT COUNT(*) FROM variants v JOIN products p ON p.id = v.product_id
         WHERE p.active = 1 AND v.printful_variant_id IS NOT NULL) AS mapped`,
  )
  .get()!;

db.close();

if (counts.mapped !== counts.variants) {
  console.error(`${counts.variants - counts.mapped} variants have no Printful variant id`);
  process.exit(1);
}

console.error(
  `Catalogue ready: ${counts.products} designs, ${counts.variants} variants, all mapped to Printful`,
);
console.log(JSON.stringify(counts));
