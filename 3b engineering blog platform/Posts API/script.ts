import { Database } from "bun:sqlite";

type Req = {
  method: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: string;
};

function parseRequest(raw: string): Req {
  const sep = raw.indexOf("\r\n\r\n");
  const head = sep === -1 ? raw : raw.slice(0, sep);
  const body = sep === -1 ? "" : raw.slice(sep + 4);
  const lines = head.split("\r\n");
  const [method, target = "/"] = (lines[0] ?? "GET /").split(" ");
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim();
  }
  const url = new URL(target, "http://local");
  return { method: (method ?? "GET").toUpperCase(), query: url.searchParams, headers, body };
}

function respond(status: number, statusText: string, payload: unknown): void {
  const body = JSON.stringify(payload);
  process.stdout.write(
    `HTTP/1.1 ${status} ${statusText}\r\n` +
      "Content-Type: application/json\r\n" +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      "Cache-Control: no-store\r\n\r\n" +
      body,
  );
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "post";
}

function titleFrom(markdown: string): string {
  const heading = markdown.split("\n").find((l) => /^#\s+\S/.test(l.trim()));
  return heading ? heading.trim().replace(/^#\s+/, "").trim() : "";
}

function stripLeadingTitle(markdown: string, title: string): string {
  const lines = markdown.split("\n");
  const i = lines.findIndex((l) => l.trim() !== "");
  if (i !== -1 && /^#\s+\S/.test(lines[i].trim()) && lines[i].trim().replace(/^#\s+/, "").trim() === title) {
    return lines.slice(i + 1).join("\n").replace(/^\s+/, "");
  }
  return markdown;
}

function excerptFrom(markdown: string): string {
  for (const block of markdown.split(/\n{2,}/)) {
    const line = block.trim();
    if (!line || /^(#|```|>|\||-{3,})/.test(line)) continue;
    const plain = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/[*_`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (plain) return plain.length > 200 ? `${plain.slice(0, 197)}…` : plain;
  }
  return "";
}

function readingMinutes(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

const db = new Database("/storage/blog/posts.db", { create: true });
db.exec("PRAGMA journal_mode = WAL");
db.exec(`CREATE TABLE IF NOT EXISTS posts (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  body TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`);

const req = parseRequest(await Bun.stdin.text());
const viewer = req.headers["x-3b-authenticated-email"] ?? "";

if (req.method === "GET") {
  const slug = req.query.get("slug");
  if (slug) {
    const post = db
      .query(
        "SELECT slug, title, author, excerpt, body, tags, minutes, published_at AS publishedAt, updated_at AS updatedAt FROM posts WHERE slug = ?",
      )
      .get(slug) as Record<string, unknown> | null;
    if (!post) respond(404, "Not Found", { error: "No post with that slug" });
    else respond(200, "OK", { post: { ...post, tags: String(post.tags).split(",").filter(Boolean) }, viewer });
  } else {
    const rows = db
      .query(
        "SELECT slug, title, author, excerpt, tags, minutes, published_at AS publishedAt, updated_at AS updatedAt FROM posts ORDER BY published_at DESC",
      )
      .all() as Record<string, unknown>[];
    respond(200, "OK", {
      posts: rows.map((r) => ({ ...r, tags: String(r.tags).split(",").filter(Boolean) })),
      viewer,
    });
  }
} else if (req.method === "POST" || req.method === "PUT") {
  let payload: { markdown?: string; title?: string; tags?: string[] | string; slug?: string; author?: string };
  try {
    payload = JSON.parse(req.body || "{}");
  } catch {
    respond(400, "Bad Request", { error: "Body must be JSON" });
    process.exit(0);
  }

  const markdown = (payload.markdown ?? "").trim();
  if (!markdown) {
    respond(400, "Bad Request", { error: "markdown is required" });
    process.exit(0);
  }

  const title = (payload.title ?? "").trim() || titleFrom(markdown) || "Untitled";
  const body = stripLeadingTitle(markdown, title).trim();
  const slug = (payload.slug ?? "").trim() || slugify(title);
  const tags = (Array.isArray(payload.tags) ? payload.tags : String(payload.tags ?? "").split(","))
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 5);
  const author = (payload.author ?? "").trim() || viewer || "3b engineering";
  const now = new Date().toISOString();
  const existing = db.query("SELECT published_at AS publishedAt FROM posts WHERE slug = ?").get(slug) as
    | { publishedAt: string }
    | null;

  db.query(
    `INSERT INTO posts (slug, title, author, excerpt, body, tags, minutes, published_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(slug) DO UPDATE SET
       title = excluded.title,
       author = excluded.author,
       excerpt = excluded.excerpt,
       body = excluded.body,
       tags = excluded.tags,
       minutes = excluded.minutes,
       updated_at = excluded.updated_at`,
  ).run(
    slug,
    title,
    author,
    excerptFrom(body),
    body,
    tags.join(","),
    readingMinutes(body),
    existing?.publishedAt ?? now,
    now,
  );

  respond(existing ? 200 : 201, existing ? "OK" : "Created", { slug, title, updated: Boolean(existing) });
} else if (req.method === "DELETE") {
  const slug = req.query.get("slug") ?? "";
  const changes = db.query("DELETE FROM posts WHERE slug = ?").run(slug).changes;
  if (!changes) respond(404, "Not Found", { error: "No post with that slug" });
  else respond(200, "OK", { slug, deleted: true });
} else {
  respond(405, "Method Not Allowed", { error: `${req.method} is not supported` });
}
