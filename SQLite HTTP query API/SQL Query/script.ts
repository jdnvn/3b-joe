import { Database } from "bun:sqlite";

const db = new Database("/step_storage/data.db", { create: true });
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

const raw = await Bun.stdin.text();

// Parse HTTP request body
const bodyStart = raw.indexOf("\r\n\r\n");
const body = bodyStart !== -1 ? raw.slice(bodyStart + 4).trim() : "";

// Parse headers for content type and method
const headerSection = bodyStart !== -1 ? raw.slice(0, bodyStart) : raw;
const requestLine = headerSection.split("\r\n")[0] || "";
const method = requestLine.split(" ")[0] || "GET";
const urlPath = requestLine.split(" ")[1] || "/";

let sql = "";
let params: any[] = [];

if (method === "POST" && body) {
  try {
    const parsed = JSON.parse(body);
    sql = parsed.sql || parsed.query || "";
    params = parsed.params || [];
  } catch {
    respond(400, { error: "Invalid JSON body. Expected: { \"sql\": \"...\", \"params\": [] }" });
    process.exit(0);
  }
} else {
  // GET: read sql from query parameter
  const url = new URL(urlPath, "http://localhost");
  sql = url.searchParams.get("sql") || "";
}

if (!sql.trim()) {
  respond(200, {
    usage: {
      POST: { body: { sql: "SELECT * FROM table_name", params: ["optional", "bind", "values"] } },
      GET: { query: "?sql=SELECT+1" },
    },
    note: "Database persists across requests. Send any valid SQL.",
  });
  process.exit(0);
}

try {
  const trimmed = sql.trim().toUpperCase();
  const isRead = trimmed.startsWith("SELECT") || trimmed.startsWith("PRAGMA") || trimmed.startsWith("EXPLAIN");

  if (isRead) {
    const stmt = db.prepare(sql);
    const rows = stmt.all(...params);
    respond(200, { rows, count: rows.length });
  } else {
    const stmt = db.prepare(sql);
    const result = stmt.run(...params);
    respond(200, {
      message: "OK",
      changes: result.changes,
      lastInsertRowid: Number(result.lastInsertRowid),
    });
  }
} catch (e: any) {
  respond(400, { error: e.message });
}

function respond(status: number, data: any) {
  const json = JSON.stringify(data, null, 2);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Bad Request"}\r\n` +
    `Content-Type: application/json\r\n` +
    `Access-Control-Allow-Origin: *\r\n` +
    `\r\n` +
    json
  );
}
