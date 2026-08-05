// Stream a single stored email attachment as a download.
//   GET /inbox-attachment?id=<attachmentId>
// Reads the SQLite mailbox mounted read-only at /storage/mailbox.
import { Database } from "bun:sqlite";

const DB_PATH = "/storage/mailbox/inbox.db";

function respondJson(status: string, body: unknown) {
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

// Sanitize a filename for the Content-Disposition header, keeping a UTF-8
// fallback via the RFC 5987 filename* form.
function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

const raw = await Bun.stdin.text();
const requestLine = raw.split(/\r?\n/, 1)[0] ?? "";
const target = requestLine.split(" ")[1] ?? "/";
const url = new URL(target, "http://local");
const idParam = url.searchParams.get("id");

if (!idParam || !/^\d+$/.test(idParam)) {
  respondJson("400 Bad Request", { error: "missing numeric 'id'" });
  process.exit(0);
}

let db: Database;
try {
  db = new Database(DB_PATH, { readonly: true });
} catch {
  respondJson("404 Not Found", { error: "attachment not found" });
  process.exit(0);
}

const row = db
  .query(
    `SELECT filename, content_type, size, content
     FROM attachments WHERE id = $id`,
  )
  .get({ $id: Number(idParam) }) as
  | { filename: string | null; content_type: string | null; size: number; content: Uint8Array }
  | null;
db.close();

if (!row) {
  respondJson("404 Not Found", { error: "attachment not found" });
  process.exit(0);
}

const bytes = Buffer.from(row.content);
process.stdout.write(
  [
    "HTTP/1.1 200 OK",
    `Content-Type: ${row.content_type || "application/octet-stream"}`,
    `Content-Length: ${bytes.length}`,
    `Content-Disposition: ${contentDisposition(row.filename || "attachment")}`,
    "Cache-Control: no-store",
    "",
    "",
  ].join("\r\n"),
);
process.stdout.write(bytes);
