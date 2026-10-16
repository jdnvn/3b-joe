import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

function json(status: number, data: unknown) {
  const payload = JSON.stringify(data);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`,
  );
}

await Bun.stdin.text();

if (!existsSync("/storage/finance/finance.db")) {
  json(200, { insights: ["No transaction data yet. Connect a bank account and wait for the first sync."] });
  process.exit(0);
}

const db = new Database("/storage/finance/finance.db", { readonly: true });
const since = new Date();
since.setMonth(since.getMonth() - 3);
const sinceStr = since.toISOString().slice(0, 10);

const byCategory = db
  .query(
    `SELECT category, substr(date,1,7) AS month, ROUND(SUM(amount),2) AS spent
     FROM transactions WHERE amount > 0 AND category != 'TRANSFER_OUT' AND COALESCE(category_detailed, '') != 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT' AND date >= ? GROUP BY category, month ORDER BY month`,
  )
  .all(sinceStr);
const topMerchants = db
  .query(
    `SELECT merchant, ROUND(SUM(amount),2) AS spent, COUNT(*) AS count
     FROM transactions WHERE amount > 0 AND category != 'TRANSFER_OUT' AND COALESCE(category_detailed, '') != 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT' AND date >= ? GROUP BY merchant ORDER BY spent DESC LIMIT 20`,
  )
  .all(sinceStr);
const budgets = db.query("SELECT category, monthly_limit FROM budgets").all();

if (byCategory.length === 0) {
  json(200, { insights: ["No transaction data yet. Connect a bank account and wait for the first sync."] });
  process.exit(0);
}

const res = await fetch(`${process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com/v1"}/messages`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "anthropic-version": "2023-06-01",
    "x-api-key": "placeholder",
  },
  body: JSON.stringify({
    model: "claude-sonnet-4-5",
    max_tokens: 1500,
    messages: [
      {
        role: "user",
        content: `You are a personal finance analyst. Based on the last 3 months of spending data below, produce 4-7 short, specific, actionable insights about spending patterns: where the most money goes, notable month-over-month changes, unusually high merchants, and budget risks. Amounts are USD.

Spending by category and month: ${JSON.stringify(byCategory)}
Top merchants: ${JSON.stringify(topMerchants)}
Budgets (monthly limits): ${JSON.stringify(budgets)}

Respond with ONLY a JSON array of insight strings, no other text.`,
      },
    ],
  }),
});
const data = await res.json();
if (!res.ok) throw new Error(`Anthropic error: ${JSON.stringify(data)}`);
const text: string = data.content?.[0]?.text ?? "[]";
const match = text.match(/\[[\s\S]*\]/);
const insights = match ? JSON.parse(match[0]) : [text];
json(200, { insights, generated_at: new Date().toISOString() });
