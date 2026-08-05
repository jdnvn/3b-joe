// Sync the real Gmail INBOX into the shared SQLite mailbox.
//   GET /inbox-sync -> { ok, fetched, inserted, total }
// Connects to Gmail over IMAP (credentials injected by the IMAP connector),
// fetches the most recent messages, and upserts them keyed by Gmail UID.
import { Database } from "bun:sqlite";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

const DB_PATH = "/storage/mailbox/inbox.db";
const MAILBOX = "INBOX";
const KEEP = 50; // most recent N messages to sync

function respond(status: number, body: unknown): never {
  const json = JSON.stringify(body);
  const reason = status === 200 ? "OK" : status === 502 ? "Bad Gateway" : "Error";
  process.stdout.write(
    [
      `HTTP/1.1 ${status} ${reason}`,
      "Content-Type: application/json; charset=utf-8",
      `Content-Length: ${Buffer.byteLength(json)}`,
      "Cache-Control: no-store",
      "",
      json,
    ].join("\r\n"),
  );
  process.exit(0);
}

// --- open + migrate the mailbox DB ---------------------------------------
const db = new Database(DB_PATH, { create: true });
db.exec("PRAGMA journal_mode = DELETE;");
db.exec(`
  CREATE TABLE IF NOT EXISTS messages (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    from_addr   TEXT,
    to_addr     TEXT,
    subject     TEXT,
    date_hdr    TEXT,
    body        TEXT,
    received_at TEXT NOT NULL,
    is_read     INTEGER NOT NULL DEFAULT 0
  );
`);
// Add the gmail_uid column on older mailboxes that predate IMAP sync.
const cols = db.query("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
if (!cols.some((c) => c.name === "gmail_uid")) {
  db.exec("ALTER TABLE messages ADD COLUMN gmail_uid TEXT;");
}
if (!cols.some((c) => c.name === "body_html")) {
  db.exec("ALTER TABLE messages ADD COLUMN body_html TEXT;");
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_gmail_uid ON messages(gmail_uid) WHERE gmail_uid IS NOT NULL;");
db.exec(`
  CREATE TABLE IF NOT EXISTS attachments (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id   INTEGER NOT NULL,
    filename     TEXT,
    content_type TEXT,
    size         INTEGER NOT NULL,
    content      BLOB NOT NULL
  );
`);
db.exec("CREATE INDEX IF NOT EXISTS idx_attachments_message ON attachments(message_id);");

const known = new Set(
  (db.query("SELECT gmail_uid FROM messages WHERE gmail_uid IS NOT NULL").all() as Array<{ gmail_uid: string }>).map(
    (r) => r.gmail_uid,
  ),
);

const insert = db.query(
  `INSERT OR IGNORE INTO messages (from_addr, to_addr, subject, date_hdr, body, body_html, received_at, is_read, gmail_uid)
   VALUES ($from, $to, $subject, $date, $body, $html, $received, $read, $uid)`,
);
// Backfill body_html on rows that predate HTML storage (mirror stays read-only).
const backfill = db.query(
  `UPDATE messages SET body_html = $html
   WHERE gmail_uid = $uid AND (body_html IS NULL OR body_html = '')`,
);

const insertAtt = db.query(
  `INSERT INTO attachments (message_id, filename, content_type, size, content)
   VALUES ($mid, $name, $ctype, $size, $content)`,
);

// --- pull from Gmail over IMAP -------------------------------------------
const tls = process.env.IMAP_TLS ?? "implicit";
const client = new ImapFlow({
  host: process.env.IMAP_HOST!,
  port: Number(process.env.IMAP_PORT ?? 993),
  secure: tls !== "off",
  auth: {
    user: process.env.IMAP_USERNAME!,
    pass: process.env.IMAP_PASSWORD!,
  },
  logger: false,
});

let fetched = 0;
let inserted = 0;

try {
  await client.connect();
  const lock = await client.getMailboxLock(MAILBOX);
  try {
    const exists = client.mailbox && typeof client.mailbox !== "boolean" ? client.mailbox.exists : 0;
    if (exists > 0) {
      const start = Math.max(1, exists - KEEP + 1);
      for await (const msg of client.fetch(`${start}:*`, {
        uid: true,
        flags: true,
        source: true,
      })) {
        fetched++;
        const uid = String(msg.uid);
        const parsed = await simpleParser(msg.source as Buffer);
        const from = parsed.from?.text ?? "(unknown sender)";
        const to = Array.isArray(parsed.to)
          ? parsed.to.map((a) => a.text).join(", ")
          : parsed.to?.text ?? null;
        const subject = parsed.subject ?? "(no subject)";
        const date = parsed.date ? parsed.date.toUTCString() : null;
        const bodyText = (parsed.text ?? "").toString().trim();
        const bodyHtml = typeof parsed.html === "string" ? parsed.html : null;
        // Keep a plain-text version for list previews even when the mail is HTML-only.
        const bodyForPreview =
          bodyText ||
          (bodyHtml
            ? bodyHtml
                .replace(/<style[\s\S]*?<\/style>/gi, " ")
                .replace(/<[^>]+>/g, " ")
                .replace(/&nbsp;/gi, " ")
                .replace(/\s+/g, " ")
                .trim()
            : "");
        const isRead = msg.flags?.has("\\Seen") ? 1 : 0;

        if (known.has(uid)) {
          // Already stored — just backfill HTML if it was missing.
          if (bodyHtml) backfill.run({ $html: bodyHtml, $uid: uid });
          continue;
        }

        const info = insert.run({
          $from: from,
          $to: to,
          $subject: subject,
          $date: date,
          $body: bodyForPreview,
          $html: bodyHtml,
          $received: parsed.date ? parsed.date.toISOString() : new Date().toISOString(),
          $read: isRead,
          $uid: uid,
        });
        if (info.changes > 0) inserted++;

        // Store attachments for newly inserted messages (skip inline images
        // that are only referenced by the HTML via a Content-ID).
        if (info.changes > 0 && Array.isArray(parsed.attachments)) {
          const mid = Number(info.lastInsertRowid);
          for (const att of parsed.attachments) {
            const isInline =
              (att.contentDisposition ?? "").toLowerCase() === "inline" && !!att.cid;
            if (isInline) continue;
            const buf = Buffer.isBuffer(att.content)
              ? att.content
              : Buffer.from(att.content as any);
            insertAtt.run({
              $mid: mid,
              $name: att.filename ?? "attachment",
              $ctype: att.contentType ?? "application/octet-stream",
              $size: buf.length,
              $content: buf,
            });
          }
        }
      }
    }
  } finally {
    lock.release();
  }
  await client.logout();
} catch (err: any) {
  console.error("IMAP sync failed:", err);
  db.close();
  respond(502, { error: err?.message ?? "IMAP sync failed" });
}

const total = (db.query("SELECT COUNT(*) AS n FROM messages").get() as { n: number }).n;
db.close();

console.error(`Synced Gmail: fetched=${fetched} inserted=${inserted} total=${total}`);
respond(200, { ok: true, fetched, inserted, total });
