import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

function respond(status: number, body: string, contentType = "application/json") {
  const head =
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}\r\n` +
    `Content-Type: ${contentType}\r\n` +
    `Cache-Control: no-store\r\n\r\n`;
  process.stdout.write(head + body);
}

const raw = await Bun.stdin.text();
const firstLine = raw.split("\r\n")[0] ?? "";
const path = firstLine.split(" ")[1] ?? "";
const url = new URL(path, "http://local");

if (!existsSync("/storage/foia/foia.db")) {
  respond(200, JSON.stringify({ documents: [], stats: { total: 0, analyzed: 0, pending: 0, flagged: 0 } }));
  process.exit(0);
}

const db = new Database("/storage/foia/foia.db", { readonly: true });

if (url.searchParams.has("text")) {
  const id = url.searchParams.get("text") ?? "";
  const row = db.query("SELECT text_path FROM documents WHERE id=?").get(id) as { text_path: string } | null;
  if (!row || !existsSync(row.text_path)) {
    respond(404, JSON.stringify({ error: "not found" }));
  } else {
    respond(200, await Bun.file(row.text_path).text(), "text/plain; charset=utf-8");
  }
  process.exit(0);
}

const docs = db
  .query(
    `SELECT id, source, title, page_url, doc_url, published, fetched_at, status,
            text_chars, summary, interest_score, flags, analyzed_at, error
     FROM documents ORDER BY COALESCE(interest_score, -1) DESC, fetched_at DESC`,
  )
  .all() as Record<string, unknown>[];

for (const d of docs) {
  d.flags = d.flags ? JSON.parse(d.flags as string) : [];
}

const stats = {
  total: docs.length,
  analyzed: docs.filter((d) => d.status === "analyzed").length,
  pending: docs.filter((d) => d.status === "pending").length,
  flagged: docs.filter((d) => Array.isArray(d.flags) && (d.flags as unknown[]).length > 0).length,
};

respond(200, JSON.stringify({ documents: docs, stats }));
