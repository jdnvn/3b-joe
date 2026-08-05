import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import mammoth from "mammoth";

// ---------- storage ----------
const ROOT = "/storage/clm";
const FILES = `${ROOT}/files`;
mkdirSync(FILES, { recursive: true });
const db = new Database(`${ROOT}/clm.db`);
db.exec("PRAGMA journal_mode = WAL;");
db.exec(`
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  title TEXT,
  doc_type TEXT,
  parties TEXT,
  source TEXT,
  status TEXT,
  content TEXT,
  orig_filename TEXT,
  orig_path TEXT,
  docx_path TEXT,
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS versions (
  id TEXT PRIMARY KEY, document_id TEXT, version INTEGER,
  content TEXT, note TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, title TEXT, transcript TEXT, created_at TEXT, updated_at TEXT
);
`);

// ---------- HTTP parsing ----------
type Req = { method: string; path: string; query: URLSearchParams; body: string };
function parseRequest(raw: string): Req {
  const sep = raw.indexOf("\r\n\r\n");
  const head = sep === -1 ? raw : raw.slice(0, sep);
  const body = sep === -1 ? "" : raw.slice(sep + 4);
  const lines = head.split("\r\n");
  const [method = "GET", target = "/"] = lines[0].split(" ");
  const url = new URL(target, "http://x");
  return { method: method.toUpperCase(), path: url.pathname, query: url.searchParams, body };
}
function respond(status: number, obj: unknown) {
  const body = JSON.stringify(obj);
  const bytes = Buffer.byteLength(body);
  process.stdout.write(
    [
      `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}`,
      "Content-Type: application/json; charset=utf-8",
      `Content-Length: ${bytes}`,
      "Access-Control-Allow-Origin: *",
      "",
      body,
    ].join("\r\n"),
  );
}
const nowIso = () => new Date().toISOString();
const newId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ---------- text extraction ----------
async function extractText(buf: Buffer, filename: string): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".docx")) {
    try {
      const { value } = await mammoth.extractRawText({ buffer: buf });
      return value;
    } catch (e) {
      return `[Could not extract text from ${filename}: ${(e as Error).message}]`;
    }
  }
  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return buf.toString("utf-8");
  }
  if (lower.endsWith(".pdf")) {
    return `[PDF text extraction is not yet supported in this version. The file "${filename}" is stored but its text was not extracted. Ask the user to paste key clauses, or upload a .docx/.txt version.]`;
  }
  // best-effort: treat as utf-8 text
  return buf.toString("utf-8");
}

function docRow(r: any) {
  return {
    id: r.id,
    title: r.title,
    doc_type: r.doc_type,
    parties: JSON.parse(r.parties || "[]"),
    source: r.source,
    status: r.status,
    orig_filename: r.orig_filename,
    has_docx: !!r.docx_path,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

// ---------- main ----------
const raw = await Bun.stdin.text();
const req = parseRequest(raw);
const action = req.query.get("action") || "";

try {
  if (req.method === "GET" && action === "list") {
    const rows = db.query("SELECT * FROM documents ORDER BY updated_at DESC").all() as any[];
    respond(200, { documents: rows.map(docRow) });
  } else if (req.method === "GET" && action === "get") {
    const id = req.query.get("id");
    const r = db.query("SELECT * FROM documents WHERE id = ?").get(id) as any;
    if (!r) { respond(404, { error: "not found" }); }
    else respond(200, { document: { ...docRow(r), content: r.content } });
  } else if (req.method === "POST" && action === "upload") {
    const payload = JSON.parse(req.body || "{}");
    const filename: string = payload.filename || "upload.txt";
    const b64: string = payload.contentBase64 || "";
    if (!b64) { respond(400, { error: "contentBase64 required" }); }
    else {
    const buf = Buffer.from(b64, "base64");
    const id = newId("doc");
    const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${FILES}/${id}_${safe}`;
    await Bun.write(path, buf);
    const text = await extractText(buf, filename);
    const ts = nowIso();
    db.query(
      `INSERT INTO documents (id,title,doc_type,parties,source,status,content,orig_filename,orig_path,docx_path,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      payload.title || filename,
      payload.doc_type || "uploaded",
      JSON.stringify(payload.parties || []),
      "uploaded",
      "received",
      text,
      filename,
      path,
      null,
      ts,
      ts,
    );
    respond(200, { id, title: payload.title || filename, chars: text.length });
    }
  } else {
    respond(400, { error: "unknown action", action, method: req.method });
  }
} catch (e) {
  console.error(e);
  respond(500, { error: (e as Error).message });
}
