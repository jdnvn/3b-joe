// Delete a message from the mailbox.
//   POST /inbox-delete  body: { "id": <number> }
// Writes to the SQLite mailbox mounted read-write at /storage/mailbox.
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

const raw = await Bun.stdin.text();
const sep = raw.search(/\r?\n\r?\n/);
const body = sep === -1 ? "" : raw.slice(sep).replace(/^\r?\n\r?\n/, "");

let payload: { id?: number } = {};
let parseError = false;
try {
  payload = JSON.parse(body || "{}");
} catch {
  parseError = true;
}

if (parseError) {
  respond("400 Bad Request", { error: "invalid JSON body" });
} else if (typeof payload.id !== "number") {
  respond("400 Bad Request", { error: "missing numeric 'id'" });
} else {
  const db = new Database(DB_PATH, { create: true });
  db.exec("PRAGMA journal_mode = DELETE;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      from_addr   TEXT, to_addr TEXT, subject TEXT, date_hdr TEXT, body TEXT,
      received_at TEXT NOT NULL, is_read INTEGER NOT NULL DEFAULT 0
    );
  `);

  const info = db
    .query(`DELETE FROM messages WHERE id = $id`)
    .run({ $id: payload.id });
  // Remove any attachments belonging to this message too.
  const hasAttachments = (
    db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='attachments'").all() as Array<{ name: string }>
  ).length > 0;
  if (hasAttachments) {
    db.query(`DELETE FROM attachments WHERE message_id = $id`).run({ $id: payload.id });
  }
  db.close();

  if (info.changes === 0) {
    respond("404 Not Found", { error: "message not found" });
  } else {
    respond("200 OK", { id: payload.id, deleted: true });
  }
}
