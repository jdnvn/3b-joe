import { Database } from "bun:sqlite";

const db = new Database("/storage/finance/finance.db", { create: true });
db.exec(`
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
CREATE TABLE IF NOT EXISTS budgets (
  category TEXT PRIMARY KEY,
  monthly_limit REAL NOT NULL
);
`);

try {
  db.exec("ALTER TABLE transactions ADD COLUMN category_detailed TEXT");
} catch {}

// Card payments and peer transfers move money rather than spend it, so analytics exclude them.
const SPEND =
  "amount > 0 AND category != 'TRANSFER_OUT' AND COALESCE(category_detailed, '') != 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT'";

const raw = await Bun.stdin.text();
const [head, ...bodyParts] = raw.split("\r\n\r\n");
const requestLine = (head ?? "").split("\r\n")[0] ?? "";
const [method = "GET", target = "/"] = requestLine.split(" ");
const url = new URL(target, "http://local");
const body = bodyParts.join("\r\n\r\n");

function json(status: number, data: unknown) {
  const payload = JSON.stringify(data);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`,
  );
}

const resource = url.searchParams.get("resource") ?? "summary";
const months = Math.min(24, Math.max(1, Number(url.searchParams.get("months") ?? 6)));
const since = new Date();
since.setMonth(since.getMonth() - months);
const sinceStr = since.toISOString().slice(0, 10);

// Plaid: positive amount = money out (spending)
if (resource === "summary" && method === "GET") {
  const byCategory = db
    .query(
      `SELECT category, ROUND(SUM(amount),2) AS spent, COUNT(*) AS count
       FROM transactions WHERE ${SPEND} AND date >= ? GROUP BY category ORDER BY spent DESC`,
    )
    .all(sinceStr);
  const byMonth = db
    .query(
      `SELECT substr(date,1,7) AS month, ROUND(SUM(CASE WHEN ${SPEND} THEN amount ELSE 0 END),2) AS spent,
              ROUND(SUM(CASE WHEN amount < 0 AND category = 'INCOME' THEN -amount ELSE 0 END),2) AS inflow
       FROM transactions WHERE date >= ? GROUP BY month ORDER BY month`,
    )
    .all(sinceStr);
  const byMonthCategory = db
    .query(
      `SELECT substr(date,1,7) AS month, category, ROUND(SUM(amount),2) AS spent
       FROM transactions WHERE ${SPEND} AND date >= ? GROUP BY month, category ORDER BY month`,
    )
    .all(sinceStr);
  const topMerchants = db
    .query(
      `SELECT merchant, ROUND(SUM(amount),2) AS spent, COUNT(*) AS count
       FROM transactions WHERE ${SPEND} AND date >= ? GROUP BY merchant ORDER BY spent DESC LIMIT 15`,
    )
    .all(sinceStr);
  const totals = db
    .query(
      `SELECT ROUND(SUM(CASE WHEN ${SPEND} THEN amount ELSE 0 END),2) AS spent,
              COUNT(*) AS transactions FROM transactions WHERE date >= ?`,
    )
    .get(sinceStr);
  json(200, { since: sinceStr, totals, byCategory, byMonth, byMonthCategory, topMerchants });
} else if (resource === "transactions" && method === "GET") {
  const category = url.searchParams.get("category");
  const rows = category
    ? db
        .query(
          `SELECT id, date, name, merchant, amount, category, pending FROM transactions
           WHERE date >= ? AND category = ? ORDER BY date DESC LIMIT 500`,
        )
        .all(sinceStr, category)
    : db
        .query(
          `SELECT id, date, name, merchant, amount, category, pending FROM transactions
           WHERE date >= ? ORDER BY date DESC LIMIT 500`,
        )
        .all(sinceStr);
  json(200, { transactions: rows });
} else if (resource === "budgets" && method === "GET") {
  const month = new Date().toISOString().slice(0, 7);
  const rows = db
    .query(
      `SELECT b.category, b.monthly_limit,
              ROUND(COALESCE((SELECT SUM(t.amount) FROM transactions t
                WHERE t.amount > 0 AND COALESCE(t.category_detailed, '') != 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT' AND t.category = b.category AND substr(t.date,1,7) = ?),0),2) AS spent
       FROM budgets b ORDER BY b.category`,
    )
    .all(month);
  json(200, { month, budgets: rows });
} else if (resource === "budgets" && method === "PUT") {
  const { category, monthly_limit } = JSON.parse(body || "{}");
  if (!category || typeof monthly_limit !== "number") {
    json(400, { error: "category and monthly_limit required" });
  } else if (monthly_limit <= 0) {
    db.query("DELETE FROM budgets WHERE category = ?").run(category);
    json(200, { ok: true, deleted: category });
  } else {
    db.query("INSERT OR REPLACE INTO budgets (category, monthly_limit) VALUES (?, ?)").run(
      category,
      monthly_limit,
    );
    json(200, { ok: true });
  }
} else if (resource === "recurring" && method === "GET") {
  const rows = db
    .query<
      { merchant: string; count: number; avg: number; min_date: string; max_date: string },
      [string]
    >(
      `SELECT merchant, COUNT(*) AS count, ROUND(AVG(amount),2) AS avg,
              MIN(date) AS min_date, MAX(date) AS max_date
       FROM transactions WHERE ${SPEND} AND date >= ?
       GROUP BY merchant HAVING count >= 3`,
    )
    .all(sinceStr);
  const recurring = rows
    .map((r) => {
      const spanDays =
        (new Date(r.max_date).getTime() - new Date(r.min_date).getTime()) / 86400000;
      const interval = spanDays / (r.count - 1);
      return { ...r, interval_days: Math.round(interval) };
    })
    .filter((r) => (r.interval_days >= 25 && r.interval_days <= 35) || (r.interval_days >= 6 && r.interval_days <= 8) || (r.interval_days >= 12 && r.interval_days <= 16))
    .map((r) => ({
      merchant: r.merchant,
      cadence: r.interval_days <= 8 ? "weekly" : r.interval_days <= 16 ? "biweekly" : "monthly",
      average_amount: r.avg,
      occurrences: r.count,
      last_charged: r.max_date,
      estimated_monthly: Math.round(r.avg * (30 / r.interval_days) * 100) / 100,
    }))
    .sort((a, b) => b.estimated_monthly - a.estimated_monthly);
  json(200, { recurring });
} else {
  json(404, { error: `Unknown resource '${resource}' for ${method}` });
}
