import { Database } from "bun:sqlite";

const PLAID = "https://production.plaid.com";

const db = new Database("/storage/finance/finance.db", { create: true });
db.exec(`
CREATE TABLE IF NOT EXISTS items (
  item_id TEXT PRIMARY KEY,
  access_token TEXT NOT NULL,
  institution TEXT,
  cursor TEXT,
  connected_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  item_id TEXT,
  account_id TEXT,
  date TEXT,
  name TEXT,
  merchant TEXT,
  amount REAL,
  category TEXT,
  pending INTEGER DEFAULT 0
);
`);
try {
  db.exec("ALTER TABLE transactions ADD COLUMN category_detailed TEXT");
} catch {}

async function plaid(path: string, payload: object) {
  const res = await fetch(`${PLAID}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Plaid ${path} failed: ${JSON.stringify(json)}`);
  return json;
}

const items = db
  .query<{ item_id: string; access_token: string; cursor: string | null }, []>(
    "SELECT item_id, access_token, cursor FROM items",
  )
  .all();

if (items.length === 0) {
  console.error("No connected items; nothing to sync.");
  process.exit(0);
}

const upsert = db.query(
  `INSERT OR REPLACE INTO transactions (id, item_id, account_id, date, name, merchant, amount, category, category_detailed, pending)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
const remove = db.query("DELETE FROM transactions WHERE id = ?");
const saveCursor = db.query("UPDATE items SET cursor = ? WHERE item_id = ?");

let added = 0;
let removed = 0;

for (const item of items) {
  let cursor = item.cursor ?? undefined;
  let hasMore = true;
  while (hasMore) {
    const page = await plaid("/transactions/sync", {
      access_token: item.access_token,
      cursor,
      count: 500,
    });
    for (const t of [...page.added, ...page.modified]) {
      upsert.run(
        t.transaction_id,
        item.item_id,
        t.account_id,
        t.date,
        t.name,
        t.merchant_name ?? t.name,
        t.amount,
        t.personal_finance_category?.primary ?? t.category?.[0] ?? "OTHER",
        t.personal_finance_category?.detailed ?? null,
        t.pending ? 1 : 0,
      );
      added++;
    }
    for (const t of page.removed) {
      remove.run(t.transaction_id);
      removed++;
    }
    cursor = page.next_cursor;
    hasMore = page.has_more;
  }
  saveCursor.run(cursor ?? null, item.item_id);
}

console.log(JSON.stringify({ synced: added, removed, items: items.length }));
