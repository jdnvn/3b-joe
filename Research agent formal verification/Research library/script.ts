import { marked } from "marked";
import { readdirSync, statSync } from "node:fs";
import { normalize } from "node:path";

const ROOT = "/storage/research";

const raw = await Bun.stdin.text();
const requestLine = raw.split("\r\n", 1)[0] ?? "";
const target = requestLine.split(" ")[1] ?? "/";
const query = new URL(target, "http://x").searchParams;
const requested = query.get("p") ?? "";

function respond(status: string, contentType: string, body: string) {
  const bytes = Buffer.byteLength(body);
  process.stdout.write(
    `HTTP/1.1 ${status}\r\ncontent-type: ${contentType}\r\ncontent-length: ${bytes}\r\n\r\n${body}`
  );
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Route-relative links keep the page working on both draft and published hosts.
function href(p: string): string {
  return `?p=${encodeURIComponent(p)}`;
}

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{color-scheme:light}
body{margin:0;background:#faf9f6;color:#1c1917;font:16px/1.65 Georgia,'Times New Roman',serif}
.wrap{max-width:820px;margin:0 auto;padding:48px 24px 96px}
header.site{border-bottom:3px double #1c1917;padding-bottom:16px;margin-bottom:32px}
header.site h1{font-size:26px;margin:0;letter-spacing:.5px}
header.site p{margin:6px 0 0;color:#57534e;font-style:italic}
nav a{color:#7c2d12;text-decoration:none;font-family:ui-monospace,monospace;font-size:13px}
nav a:hover{text-decoration:underline}
.card{border:1px solid #d6d3d1;background:#fff;border-radius:6px;padding:18px 22px;margin:14px 0}
.card h2{margin:0 0 4px;font-size:19px}
.card h2 a{color:#1c1917;text-decoration:none}
.card h2 a:hover{color:#7c2d12}
.meta{color:#78716c;font-size:13px;font-family:ui-monospace,monospace}
.files a{display:inline-block;margin:2px 10px 2px 0;font-family:ui-monospace,monospace;font-size:13px;color:#7c2d12;text-decoration:none}
.files a:hover{text-decoration:underline}
article h1{font-size:28px;line-height:1.25}
article h2{border-bottom:1px solid #e7e5e4;padding-bottom:4px}
article pre{background:#1c1917;color:#e7e5e4;padding:14px 16px;border-radius:6px;overflow-x:auto;font-size:13px;line-height:1.5}
article code{font-family:ui-monospace,monospace;font-size:.9em}
article :not(pre)>code{background:#efece6;padding:1px 5px;border-radius:4px}
article blockquote{border-left:3px solid #a8a29e;margin-left:0;padding-left:16px;color:#57534e}
article a{color:#7c2d12}
article table{border-collapse:collapse}article td,article th{border:1px solid #d6d3d1;padding:4px 10px}
pre.raw{background:#1c1917;color:#e7e5e4;padding:14px 16px;border-radius:6px;overflow-x:auto;font-size:13px;line-height:1.5;white-space:pre-wrap}
.empty{border:1px dashed #a8a29e;border-radius:6px;padding:32px;text-align:center;color:#57534e;font-style:italic}
</style></head><body><div class="wrap">
<header class="site"><h1>Research Library</h1><p>An autonomous agent's weekly investigations at the frontier of software</p></header>
${body}
</div></body></html>`;
}

function safePath(p: string): string | null {
  const full = normalize(`${ROOT}/${p}`);
  if (full !== ROOT && !full.startsWith(`${ROOT}/`)) return null;
  return full;
}

function listDir(dir: string): string[] {
  try {
    return readdirSync(dir).sort();
  } catch {
    return [];
  }
}

async function renderFile(rel: string) {
  const full = safePath(rel);
  if (!full || !(await Bun.file(full).exists())) {
    respond("404 Not Found", "text/html; charset=utf-8", page("Not found", `<nav><a href="?">&larr; library</a></nav><div class="empty">No such file: ${esc(rel)}</div>`));
    return;
  }
  const text = await Bun.file(full).text();
  const nav = `<nav><a href="?">&larr; library</a> &nbsp; <span class="meta">${esc(rel)}</span></nav>`;
  const body = rel.endsWith(".md")
    ? `<article>${await marked.parse(text)}</article>`
    : `<pre class="raw">${esc(text)}</pre>`;
  respond("200 OK", "text/html; charset=utf-8", page(rel, `${nav}${body}`));
}

async function renderIndex() {
  const entries = listDir(ROOT);
  const projects = entries.filter((e) => {
    try {
      return statSync(`${ROOT}/${e}`).isDirectory();
    } catch {
      return false;
    }
  });
  let cards = "";
  for (const slug of projects) {
    const files = listDir(`${ROOT}/${slug}`).filter((f) => {
      try {
        return statSync(`${ROOT}/${slug}/${f}`).isFile();
      } catch {
        return false;
      }
    });
    const paper = files.includes("paper.md") ? `${slug}/paper.md` : null;
    let title = slug;
    let abstract = "";
    if (paper) {
      const text = await Bun.file(`${ROOT}/${paper}`).text();
      const h1 = text.match(/^#\s+(.+)$/m);
      if (h1) title = h1[1];
      const para = text
        .split(/\n\s*\n/)
        .map((s) => s.trim())
        .find((s) => s && !s.startsWith("#"));
      if (para) abstract = para.replace(/[#*_`>]/g, "").slice(0, 280);
    }
    const links = files
      .map((f) => `<a href="${href(`${slug}/${f}`)}">${esc(f)}</a>`)
      .join("");
    cards += `<div class="card"><h2>${paper ? `<a href="${href(paper)}">${esc(title)}</a>` : esc(title)}</h2>
<div class="meta">${esc(slug)}</div>
${abstract ? `<p>${esc(abstract)}…</p>` : ""}
<div class="files">${links}</div></div>`;
  }
  const hasLedger = entries.includes("ledger.md");
  const body = `
<nav>${hasLedger ? `<a href="${href("ledger.md")}">research ledger</a>` : ""}</nav>
${cards || `<div class="empty">Nothing published yet — the agent's first research cycle will appear here.</div>`}`;
  respond("200 OK", "text/html; charset=utf-8", page("Research Library", body));
}

if (requested) await renderFile(requested);
else await renderIndex();
