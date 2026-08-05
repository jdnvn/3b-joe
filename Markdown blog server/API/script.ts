import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, unlinkSync } from "fs";
import { join } from "path";

const STORAGE = "/storage/blog-posts";
mkdirSync(STORAGE, { recursive: true });

const input = await Bun.stdin.text();
const [requestLine] = input.split("\r\n");
const [method, fullPath] = requestLine.split(" ");
const url = new URL(fullPath, "http://localhost");
const action = url.searchParams.get("action");

function json(data: any, status = 200) {
  const body = JSON.stringify(data);
  return `HTTP/1.1 ${status} OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n\r\n${body}`;
}

if (method === "OPTIONS") {
  process.stdout.write(`HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\n\r\n`);
  process.exit(0);
}

if (action === "list") {
  const files = existsSync(STORAGE) ? readdirSync(STORAGE).filter(f => f.endsWith(".json")) : [];
  const posts = files.map(f => {
    const data = JSON.parse(readFileSync(join(STORAGE, f), "utf-8"));
    return data;
  }).sort((a, b) => b.updatedAt - a.updatedAt);
  process.stdout.write(json(posts));
} else if (action === "get") {
  const id = url.searchParams.get("id");
  const file = join(STORAGE, `${id}.json`);
  if (!existsSync(file)) {
    process.stdout.write(json({ error: "Not found" }, 404));
  } else {
    process.stdout.write(json(JSON.parse(readFileSync(file, "utf-8"))));
  }
} else if (action === "save" && method === "POST") {
  const body = input.split("\r\n\r\n").slice(1).join("\r\n\r\n");
  const post = JSON.parse(body);
  const id = post.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const data = {
    id,
    title: post.title || "Untitled",
    slug: post.slug || id,
    content: post.content || "",
    published: post.published ?? false,
    createdAt: post.createdAt || Date.now(),
    updatedAt: Date.now(),
  };
  writeFileSync(join(STORAGE, `${id}.json`), JSON.stringify(data));
  process.stdout.write(json(data));
} else if (action === "delete") {
  const id = url.searchParams.get("id");
  const file = join(STORAGE, `${id}.json`);
  if (existsSync(file)) unlinkSync(file);
  process.stdout.write(json({ ok: true }));
} else {
  process.stdout.write(json({ error: "Unknown action" }, 400));
}
