import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

const DB_PATH = "/storage/guestbook/guestbook.db";

function json(body: unknown): string {
  const payload = JSON.stringify(body);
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

type Entry = { id: number; name: string; message: string; created_at: string };

function main() {
  // Volume is mounted read-only; if no one has signed yet the DB won't exist.
  if (!existsSync(DB_PATH)) {
    process.stdout.write(json({ entries: [], total: 0 }));
    return;
  }

  const db = new Database(DB_PATH, { readonly: true });
  let entries: Entry[] = [];
  try {
    entries = db.query(
      "SELECT id, name, message, created_at FROM entries ORDER BY id DESC LIMIT 100"
    ).all() as Entry[];
  } catch {
    // Table not created yet.
  }
  db.close();

  process.stdout.write(json({ entries, total: entries.length }));
}

main();
