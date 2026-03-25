import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";

const DIR = "/storage/guestbook";
const DB_PATH = `${DIR}/guestbook.db`;

function json(count: number): string {
  const payload = JSON.stringify({ count });
  return [
    "HTTP/1.1 200 OK",
    "Content-Type: application/json; charset=utf-8",
    "Access-Control-Allow-Origin: *",
    "Cache-Control: no-store",
    `Content-Length: ${Buffer.byteLength(payload)}`,
    "",
    payload,
  ].join("\r\n");
}

function main() {
  mkdirSync(DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.run("PRAGMA journal_mode = DELETE;");
  db.run("CREATE TABLE IF NOT EXISTS counter (id INTEGER PRIMARY KEY CHECK (id = 1), hits INTEGER NOT NULL);");
  db.run("INSERT OR IGNORE INTO counter (id, hits) VALUES (1, 0);");
  db.run("UPDATE counter SET hits = hits + 1 WHERE id = 1;");
  const hits = (db.query("SELECT hits FROM counter WHERE id = 1").get() as { hits: number }).hits;
  db.close();
  process.stdout.write(json(hits));
}

main();
