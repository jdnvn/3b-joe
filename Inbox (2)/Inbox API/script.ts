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
        // Attach metadata for any files on this message (never the bytes —
        // those are streamed by the Attachment step on demand).
        const hasAttachments = (
          db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='attachments'").all() as Array<{ name: string }>
        ).length > 0;
        const attachments = hasAttachments
          ? db
              .query(
                `SELECT id, filename, content_type, size
                 FROM attachments WHERE message_id = $id ORDER BY id`,
              )
              .all({ $id: Number(idParam) })
          : [];
        respond("200 OK", { message: { ...(row as object), attachments } });
      }
    } else {
      const tableCols = (db.query("PRAGMA table_info(messages)").all() as Array<{ name: string }>).map(
        (c) => c.name,
      );
      const hasGmailUid = tableCols.includes("gmail_uid");
      const hasAttachmentsTable = (
        db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='attachments'").all() as Array<{ name: string }>
      ).length > 0;
      const rows = db
        .query(
          `SELECT m.id, m.from_addr, m.subject, m.date_hdr, m.received_at, m.is_read,
                  substr(m.body, 1, 160) AS preview,
                  ${hasGmailUid
                    ? "CASE WHEN m.gmail_uid IS NOT NULL THEN 'gmail' ELSE 'forwarded' END"
                    : "'forwarded'"} AS source,
                  ${hasAttachmentsTable
                    ? "(SELECT COUNT(*) FROM attachments a WHERE a.message_id = m.id)"
                    : "0"} AS attachment_count
           FROM messages m ORDER BY m.id DESC`,
        )
        .all();
      const unread = rows.filter((r: any) => !r.is_read).length;
      respond("200 OK", { messages: rows, unread, total: rows.length });
    }
  } finally {
    db.close();
  }
}
