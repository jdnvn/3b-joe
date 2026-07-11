// Read-only mailbox API.
//   GET /inbox-api            -> { messages: [...summary] }
//   GET /inbox-api?id=<id>    -> { message: {...full} }
// Reads the SQLite mailbox mounted read-only at /storage/mailbox.
import { Database } from "bun:sqlite";

const DB_PATH = "/storage/mailbox/inbox.db";

function respond(status: string, body: unknown) {
  const json = JSON.stringify(body);
  process.stdout.write(
    [
      `HTTP/1.1 ${status}`,
      "Content-Type: application/json; charset=utf-8",
      `Content-Length: ${Buffer.byteLength(json)}`,
      "Cache-Control: no-store",
      "",
      json,
    ].join("\r\n"),
  );
}

// Parse the request line of the inbound HTTP request to extract query params.
const raw = await Bun.stdin.text();
const requestLine = raw.split(/\r?\n/, 1)[0] ?? "";
const target = requestLine.split(" ")[1] ?? "/";
const url = new URL(target, "http://local");
const idParam = url.searchParams.get("id");

let db: Database | null = null;
try {
  db = new Database(DB_PATH, { readonly: true });
} catch {
  // Mailbox not created yet (no mail received): return an empty inbox.
  db = null;
}

if (!db) {
  respond("200 OK", { messages: [], unread: 0, total: 0 });
} else {
  try {
    const hasHtml = (db.query("PRAGMA table_info(messages)").all() as Array<{ name: string }>).some(
      (c) => c.name === "body_html",
    );
    if (idParam) {
      const row = db
        .query(
          `SELECT id, from_addr, to_addr, subject, date_hdr, body,
                  ${hasHtml ? "body_html" : "NULL AS body_html"}, received_at, is_read
           FROM messages WHERE id = $id`,
        )
        .get({ $id: Number(idParam) });
      if (!row) {
        respond("404 Not Found", { error: "message not found" });
      } else {
        respond("200 OK", { message: row });
      }
    } else {
      const rows = db
        .query(
          `SELECT id, from_addr, subject, date_hdr, received_at, is_read,
                  substr(body, 1, 160) AS preview
           FROM messages ORDER BY id DESC`,
        )
        .all();
      const unread = rows.filter((r: any) => !r.is_read).length;
      respond("200 OK", { messages: rows, unread, total: rows.length });
    }
  } finally {
    db.close();
  }
}
