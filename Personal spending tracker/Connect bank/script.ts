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
CREATE TABLE IF NOT EXISTS budgets (
  category TEXT PRIMARY KEY,
  monthly_limit REAL NOT NULL
);
`);

const raw = await Bun.stdin.text();
const [head, ...bodyParts] = raw.split("\r\n\r\n");
const requestLine = (head ?? "").split("\r\n")[0] ?? "";
const [method = "GET", target = "/"] = requestLine.split(" ");
const url = new URL(target, "http://local");
const body = bodyParts.join("\r\n\r\n");

function respond(status: number, contentType: string, payload: string) {
  const bytes = Buffer.byteLength(payload);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}\r\nContent-Type: ${contentType}\r\nContent-Length: ${bytes}\r\n\r\n${payload}`,
  );
}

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

const action = url.searchParams.get("action");

if (method === "POST" && action === "link_token") {
  const json = await plaid("/link/token/create", {
    user: { client_user_id: "3b-personal-finance" },
    client_name: "Personal spending tracker",
    products: ["transactions"],
    country_codes: ["US"],
    language: "en",
  });
  respond(200, "application/json", JSON.stringify({ link_token: json.link_token }));
} else if (method === "POST" && action === "exchange") {
  const { public_token, institution } = JSON.parse(body || "{}");
  const json = await plaid("/item/public_token/exchange", { public_token });
  db.query(
    "INSERT OR REPLACE INTO items (item_id, access_token, institution, cursor) VALUES (?, ?, ?, NULL)",
  ).run(json.item_id, json.access_token, institution ?? null);
  respond(200, "application/json", JSON.stringify({ ok: true, item_id: json.item_id }));
} else if (method === "GET" && action === "items") {
  const items = db.query("SELECT item_id, institution, connected_at FROM items").all();
  respond(200, "application/json", JSON.stringify({ items }));
} else {
  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect bank accounts</title>
<script src="https://cdn.plaid.com/link/v2/stable/link-initialize.js"></script>
<style>
  body { font-family: system-ui, sans-serif; background: #f8fafc; margin: 0; display: grid; place-items: center; min-height: 100vh; }
  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px; max-width: 420px; width: 100%; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
  h1 { font-size: 20px; margin: 0 0 8px; }
  p { color: #64748b; font-size: 14px; }
  button { background: #0f172a; color: #fff; border: 0; border-radius: 8px; padding: 10px 18px; font-size: 15px; cursor: pointer; }
  button:disabled { opacity: .5; cursor: default; }
  ul { padding-left: 18px; color: #334155; font-size: 14px; }
  .status { margin-top: 12px; font-size: 14px; color: #059669; }
</style>
</head>
<body>
<div class="card">
  <h1>Connect a bank or card</h1>
  <p>Link your accounts through Plaid. Transactions sync automatically every morning.</p>
  <ul id="items"></ul>
  <button id="connect">Connect an account</button>
  <div class="status" id="status"></div>
</div>
<script>
const base = location.pathname;
async function loadItems() {
  const r = await fetch(base + "?action=items");
  const d = await r.json();
  document.getElementById("items").innerHTML = d.items
    .map((i) => "<li>" + (i.institution || i.item_id) + " — connected " + i.connected_at + "</li>")
    .join("");
}
loadItems();
document.getElementById("connect").onclick = async () => {
  const btn = document.getElementById("connect");
  btn.disabled = true;
  try {
    const r = await fetch(base + "?action=link_token", { method: "POST" });
    const { link_token } = await r.json();
    const handler = Plaid.create({
      token: link_token,
      onSuccess: async (public_token, metadata) => {
        await fetch(base + "?action=exchange", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ public_token, institution: metadata.institution && metadata.institution.name }),
        });
        document.getElementById("status").textContent = "Connected! Transactions will appear after the next sync.";
        loadItems();
        btn.disabled = false;
      },
      onExit: () => { btn.disabled = false; },
    });
    handler.open();
  } catch (e) {
    document.getElementById("status").textContent = "Failed: " + e;
    btn.disabled = false;
  }
};
</script>
</body>
</html>`;
  respond(200, "text/html; charset=utf-8", html);
}
