import { Database } from "bun:sqlite";

const raw = await Bun.stdin.text();

function parseRequest(input: string) {
  const m = input.match(/\r?\n\r?\n/);
  const head = m ? input.slice(0, m.index) : input;
  const body = m ? input.slice(m.index! + m[0].length) : "";
  const lines = head.split(/\r?\n/);
  const [method = "GET", target = "/"] = lines[0]?.split(" ") ?? [];
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim();
  }
  const url = new URL(target, "http://local");
  return { method, headers, body, query: url.searchParams };
}

function respond(status: number, data: unknown) {
  const body = JSON.stringify(data);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}\r\ncontent-type: application/json\r\n\r\n${body}`
  );
  process.exit(0);
}

const req = parseRequest(raw);
const user = req.headers["x-3b-authenticated-email"];
if (!user) respond(401, { error: "Not authenticated" });

const db = new Database("/storage/blog/blog.db");
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS drafts (
    id TEXT PRIMARY KEY,
    user TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL DEFAULT '',
    tone TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    draft_id TEXT NOT NULL,
    user TEXT NOT NULL,
    review_json TEXT NOT NULL,
    content_snapshot TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

if (req.method === "GET") {
  const id = req.query.get("id");
  if (id) {
    const draft = db.query("SELECT * FROM drafts WHERE id = ? AND user = ?").get(id, user) as any;
    if (!draft) respond(404, { error: "Draft not found" });
    const review = db
      .query("SELECT * FROM reviews WHERE draft_id = ? AND user = ? ORDER BY created_at DESC LIMIT 1")
      .get(id, user) as any;
    respond(200, {
      draft,
      review: review
        ? { ...JSON.parse(review.review_json), id: review.id, createdAt: review.created_at, contentSnapshot: review.content_snapshot }
        : null,
    });
  }
  const drafts = db
    .query("SELECT id, title, subject, tone, status, created_at, updated_at, substr(content, 1, 200) AS preview FROM drafts WHERE user = ? ORDER BY updated_at DESC")
    .all(user);
  respond(200, { drafts });
}

if (req.method === "POST") {
  let payload: any;
  try {
    payload = JSON.parse(req.body);
  } catch {
    respond(400, { error: "Invalid JSON body" });
  }
  const now = new Date().toISOString();

  if (payload.action === "delete") {
    db.query("DELETE FROM drafts WHERE id = ? AND user = ?").run(payload.id, user);
    db.query("DELETE FROM reviews WHERE draft_id = ? AND user = ?").run(payload.id, user);
    respond(200, { ok: true });
  }

  if (payload.action === "save") {
    const { id, title = "", subject = "", tone = "", content = "", status = "draft" } = payload;
    if (id) {
      const existing = db.query("SELECT id FROM drafts WHERE id = ? AND user = ?").get(id, user);
      if (!existing) respond(404, { error: "Draft not found" });
      db.query(
        "UPDATE drafts SET title = ?, subject = ?, tone = ?, content = ?, status = ?, updated_at = ? WHERE id = ? AND user = ?"
      ).run(title, subject, tone, content, status, now, id, user);
      respond(200, { id });
    }
    const newId = crypto.randomUUID();
    db.query(
      "INSERT INTO drafts (id, user, title, subject, tone, content, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(newId, user, title, subject, tone, content, status, now, now);
    respond(200, { id: newId });
  }

  respond(400, { error: "Unknown action" });
}

respond(405, { error: "Method not allowed" });
