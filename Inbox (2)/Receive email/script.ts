// Inbound email trigger: parse the raw RFC 822 message from stdin and store it
// in the shared SQLite mailbox on the "mailbox" volume. Handles MIME multipart
// messages, extracting a readable text body.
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
// Keep schema aligned with Sync Gmail so the read-only API can always select these.
for (const [col, type] of [["gmail_uid", "TEXT"], ["body_html", "TEXT"]] as const) {
  const has = (db.query("PRAGMA table_info(messages)").all() as Array<{ name: string }>).some(
    (c) => c.name === col,
  );
  if (!has) db.exec(`ALTER TABLE messages ADD COLUMN ${col} ${type};`);
}
// Attachments live in their own table, one row per file, keyed by message id.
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

// --- minimal MIME parsing -------------------------------------------------

type Part = { headers: Record<string, string>; body: string };

function splitHeaders(raw: string): Part {
  const sep = raw.search(/\r?\n\r?\n/);
  const headerBlock = sep === -1 ? raw : raw.slice(0, sep);
  const body = sep === -1 ? "" : raw.slice(sep).replace(/^\r?\n\r?\n/, "");
  const unfolded = headerBlock.replace(/\r?\n[ \t]+/g, " ");
  const headers: Record<string, string> = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const m = line.match(/^([!-9;-~]+):\s*(.*)$/);
    if (m) headers[m[1].toLowerCase()] = m[2];
  }
  return { headers, body };
}

function decodeTransfer(body: string, enc: string | undefined): string {
  const e = (enc ?? "").toLowerCase().trim();
  if (e === "base64") {
    try {
      return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf-8");
    } catch {
      return body;
    }
  }
  if (e === "quoted-printable") {
    return body
      .replace(/=\r?\n/g, "") // soft line breaks
      .replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }
  return body;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/(p|div|br|tr|h[1-6]|li)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Walk a MIME part and return the best readable text. Prefers text/plain,
// falls back to stripped text/html.
function extractText(part: Part): string {
  const ctype = (part.headers["content-type"] ?? "text/plain").toLowerCase();
  const enc = part.headers["content-transfer-encoding"];

  if (ctype.startsWith("multipart/")) {
    const bm = (part.headers["content-type"] ?? "").match(/boundary="?([^";]+)"?/i);
    if (!bm) return part.body;
    const boundary = bm[1];
    const segments = part.body.split(`--${boundary}`);
    let plain = "";
    let htmlText = "";
    for (const seg of segments) {
      const trimmed = seg.replace(/^\r?\n/, "");
      if (!trimmed || trimmed.startsWith("--")) continue;
      const sub = splitHeaders(trimmed);
      const subType = (sub.headers["content-type"] ?? "text/plain").toLowerCase();
      const text = extractText(sub);
      if (subType.startsWith("text/plain") && !plain) plain = text;
      else if (subType.startsWith("text/html") && !htmlText) htmlText = text;
      else if (subType.startsWith("multipart/") && !plain) plain = text;
    }
    return (plain || htmlText).trim();
  }

  const decoded = decodeTransfer(part.body, enc);
  if (ctype.startsWith("text/html")) return stripHtml(decoded);
  return decoded.trim();
}

// Decode a MIME encoded-word (RFC 2047) filename like =?utf-8?B?...?=.
function decodeMimeWord(s: string): string {
  return s.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_, cs, enc, txt) => {
    try {
      if (enc.toUpperCase() === "B") return Buffer.from(txt, "base64").toString("utf-8");
      const q = txt.replace(/_/g, " ").replace(/=([0-9A-Fa-f]{2})/g, (_m: string, h: string) =>
        String.fromCharCode(parseInt(h, 16)),
      );
      return Buffer.from(q, "binary").toString("utf-8");
    } catch {
      return txt;
    }
  });
}

function paramValue(header: string | undefined, key: string): string | undefined {
  if (!header) return undefined;
  const m = header.match(new RegExp(`${key}\\s*=\\s*"([^"]*)"|${key}\\s*=\\s*([^;\\s]+)`, "i"));
  const raw = m ? (m[1] ?? m[2]) : undefined;
  return raw ? decodeMimeWord(raw) : undefined;
}

type Attachment = { filename: string; contentType: string; content: Buffer };

// Decode a leaf part's body into raw bytes according to its transfer encoding.
function decodeBytes(body: string, enc: string | undefined): Buffer {
  const e = (enc ?? "").toLowerCase().trim();
  if (e === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64");
  if (e === "quoted-printable") {
    const decoded = body
      .replace(/=\r?\n/g, "")
      .replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    return Buffer.from(decoded, "binary");
  }
  return Buffer.from(body, "utf-8");
}

// Walk the MIME tree and collect every part that looks like an attachment.
function collectAttachments(part: Part): Attachment[] {
  const ctype = (part.headers["content-type"] ?? "text/plain").toLowerCase();
  const disp = (part.headers["content-disposition"] ?? "").toLowerCase();

  if (ctype.startsWith("multipart/")) {
    const bm = (part.headers["content-type"] ?? "").match(/boundary="?([^";]+)"?/i);
    if (!bm) return [];
    const boundary = bm[1];
    const out: Attachment[] = [];
    for (const seg of part.body.split(`--${boundary}`)) {
      const trimmed = seg.replace(/^\r?\n/, "");
      if (!trimmed || trimmed.startsWith("--")) continue;
      out.push(...collectAttachments(splitHeaders(trimmed)));
    }
    return out;
  }

  const filename =
    paramValue(part.headers["content-disposition"], "filename") ??
    paramValue(part.headers["content-type"], "name");
  const isAttachment = disp.startsWith("attachment") || (!!filename && !ctype.startsWith("text/"));
  if (!isAttachment) return [];

  const content = decodeBytes(part.body, part.headers["content-transfer-encoding"]);
  return [
    {
      filename: filename ?? "attachment",
      contentType: ctype.split(";")[0].trim() || "application/octet-stream",
      content,
    },
  ];
}

// --- main -----------------------------------------------------------------

const raw = await Bun.stdin.text();
const top = splitHeaders(raw);
const headers = top.headers;

const msg = {
  from: headers["from"] ?? "(unknown sender)",
  to: headers["to"] ?? null,
  subject: headers["subject"] ?? "(no subject)",
  date: headers["date"] ?? null,
  body: extractText(top) || top.body.trim(),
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

const messageId = Number(info.lastInsertRowid);
const attachments = collectAttachments(top);
if (attachments.length) {
  const insertAtt = db.query(
    `INSERT INTO attachments (message_id, filename, content_type, size, content)
     VALUES ($mid, $name, $ctype, $size, $content)`,
  );
  for (const a of attachments) {
    insertAtt.run({
      $mid: messageId,
      $name: a.filename,
      $ctype: a.contentType,
      $size: a.content.length,
      $content: a.content,
    });
  }
}

db.close();

console.error(
  `Stored email #${info.lastInsertRowid} from ${msg.from} subject="${msg.subject}" attachments=${attachments.length}`,
);
console.log(JSON.stringify({ id: info.lastInsertRowid, ...msg }));
