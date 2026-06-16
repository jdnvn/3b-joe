import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";

const DIR = "/storage/guestbook";
const DB_PATH = `${DIR}/guestbook.db`;

function json(status: number, body: unknown): string {
  const payload = JSON.stringify(body);
  return [
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : status === 400 ? "Bad Request" : "Error"}`,
    "Content-Type: application/json; charset=utf-8",
    "Access-Control-Allow-Origin: *",
    `Content-Length: ${Buffer.byteLength(payload)}`,
    "",
    payload,
  ].join("\r\n");
}

// Parse an RFC 7230 HTTP request: split headers from body.
function parseBody(raw: string): string {
  const idx = raw.indexOf("\r\n\r\n");
  return idx === -1 ? "" : raw.slice(idx + 4);
}

const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

async function main() {
  const raw = await Bun.stdin.text();
  const body = parseBody(raw);

  let name = "";
  let message = "";
  try {
    const data = JSON.parse(body || "{}");
    name = String(data.name ?? "");
    message = String(data.message ?? "");
  } catch {
    process.stdout.write(json(400, { error: "Invalid JSON body." }));
    return;
  }

  name = clip(name, 40);
  message = clip(message, 280);

  if (!name || !message) {
    process.stdout.write(json(400, { error: "Name and message are both required." }));
    return;
  }

  mkdirSync(DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.run("PRAGMA journal_mode = DELETE;");
  db.run(`
    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  db.query("INSERT INTO entries (name, message) VALUES (?, ?)").run(name, message);
  const total = (db.query("SELECT COUNT(*) AS c FROM entries").get() as { c: number }).c;
  db.close();

  process.stdout.write(json(200, { ok: true, total }));
}

main();
