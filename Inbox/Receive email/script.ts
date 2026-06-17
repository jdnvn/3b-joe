// Inbound email trigger: parse the raw RFC 822 message from stdin and store it
// in the shared SQLite mailbox on the "mailbox" volume.
import { Database } from "bun:sqlite";

const DB_PATH = "/storage/mailbox/inbox.db";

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

const raw = await Bun.stdin.text();

// Split headers from body on the first blank line.
const sep = raw.search(/\r?\n\r?\n/);
const headerBlock = sep === -1 ? raw : raw.slice(0, sep);
const body = sep === -1 ? "" : raw.slice(sep).replace(/^\r?\n\r?\n/, "");

// Unfold folded header lines (continuation lines start with whitespace).
const unfolded = headerBlock.replace(/\r?\n[ \t]+/g, " ");
const headers: Record<string, string> = {};
for (const line of unfolded.split(/\r?\n/)) {
  const m = line.match(/^([!-9;-~]+):\s*(.*)$/);
  if (m) headers[m[1].toLowerCase()] = m[2];
}

const msg = {
  from: headers["from"] ?? "(unknown sender)",
  to: headers["to"] ?? null,
  subject: headers["subject"] ?? "(no subject)",
  date: headers["date"] ?? null,
  body: body.trim(),
};

const info = db
  .query(
    `INSERT INTO messages (from_addr, to_addr, subject, date_hdr, body, received_at)
     VALUES ($from, $to, $subject, $date, $body, $received)`,
  )
  .run({
    $from: msg.from,
    $to: msg.to,
    $subject: msg.subject,
    $date: msg.date,
    $body: msg.body,
    $received: new Date().toISOString(),
  });

db.close();

console.error(`Stored email #${info.lastInsertRowid} from ${msg.from} subject="${msg.subject}"`);
console.log(JSON.stringify({ id: info.lastInsertRowid, ...msg }));
