import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "fs";
import { parse as parseYaml } from "yaml";

const REPO = "jdnvn/blog";
const POSTS_DIR = "Blog/";
const ROOT = "/storage/blog-site";
const ASSETS = `${ROOT}/assets`;
const SITE = `${ROOT}/site.json`;
// Bump when the snapshot format or Markdown transforms change, to force a rebuild.
const VERSION = 1;
const MAX_ASSET_BYTES = 20_000_000;
const IMAGE_EXT = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp"]);

type TreeEntry = { path: string; type: string; sha: string; size?: number };
type NoteCache = { sha: string; publish: boolean; meta?: Record<string, unknown>; body?: string; publishedAt?: number };
type Post = { slug: string; title: string; date: number; path: string; content: string };
type Site = { version: number; commit: string; syncedAt: number; posts: Post[]; notes: Record<string, NoteCache> };

const log = (...args: unknown[]) => console.error(...args);

async function gh(path: string, accept = "application/vnd.github+json") {
  const response = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    headers: { Accept: accept, "X-GitHub-Api-Version": "2022-11-28" },
  });
  if (!response.ok) throw new Error(`GitHub ${path} returned ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return response;
}
const blob = (sha: string) => gh(`/git/blobs/${sha}`, "application/vnd.github.raw+json");

const previous: Site | null = existsSync(SITE) ? JSON.parse(readFileSync(SITE, "utf8")) : null;
const commit = (await (await gh("/commits/HEAD", "application/vnd.github.sha")).text()).trim();
if (previous?.version === VERSION && previous.commit === commit) {
  log(`Up to date at ${commit}`);
  process.exit(0);
}

const tree = await (await gh(`/git/trees/${commit}?recursive=1`)).json() as { tree: TreeEntry[]; truncated: boolean };
if (tree.truncated) throw new Error("Repository tree is too large to list in one request");
const files = tree.tree.filter(entry => entry.type === "blob");
const byPath = new Map(files.map(file => [file.path.toLowerCase(), file]));
const byName = new Map<string, TreeEntry[]>();
for (const file of files) {
  const name = basename(file.path).toLowerCase();
  byName.set(name, [...(byName.get(name) ?? []), file]);
}

function basename(path: string) { return path.slice(path.lastIndexOf("/") + 1); }
function extension(path: string) { const name = basename(path); const dot = name.lastIndexOf("."); return dot > 0 ? name.slice(dot + 1).toLowerCase() : ""; }
function slugify(text: string) {
  return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "post";
}

// Resolve a link target the way Obsidian does: exact vault path, path relative to the note, then shortest path with that file name.
function resolve(target: string, fromPath: string, defaultExt = ""): TreeEntry | undefined {
  let clean = target.trim().replace(/^<|>$/g, "");
  try { clean = decodeURI(clean); } catch {}
  clean = clean.replace(/^\.?\//, "");
  const candidates = defaultExt && !extension(clean) ? [`${clean}.${defaultExt}`, clean] : [clean];
  const dir = fromPath.includes("/") ? fromPath.slice(0, fromPath.lastIndexOf("/") + 1) : "";
  for (const candidate of candidates) {
    const found = byPath.get(candidate.toLowerCase()) ?? byPath.get(normalize(dir + candidate).toLowerCase())
      ?? byName.get(basename(candidate).toLowerCase())?.slice().sort((a, b) => a.path.length - b.path.length)[0];
    if (found) return found;
  }
}
function normalize(path: string) {
  const parts: string[] = [];
  for (const part of path.split("/")) part === ".." ? parts.pop() : part && part !== "." && parts.push(part);
  return parts.join("/");
}

function parseNote(raw: string, path: string): { publish: boolean; meta: Record<string, unknown>; body: string } {
  const match = raw.replace(/^\uFEFF/, "").match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return { publish: false, meta: {}, body: raw };
  try {
    const meta = (parseYaml(match[1]) ?? {}) as Record<string, unknown>;
    if (typeof meta !== "object" || Array.isArray(meta)) throw new Error("frontmatter is not a map");
    const publish = meta.publish === true || String(meta.publish).toLowerCase() === "true";
    return { publish, meta, body: raw.slice(match[0].length) };
  } catch (error) {
    log(`Skipping ${path}: invalid frontmatter (${(error as Error).message})`);
    return { publish: false, meta: {}, body: "" };
  }
}

function toTime(value: unknown): number | undefined {
  if (value instanceof Date && !isNaN(value.getTime())) return value.getTime();
  if (typeof value === "string" || typeof value === "number") {
    const time = Date.parse(String(value));
    if (!isNaN(time)) return time;
  }
}

// Load notes in the posts folder, reusing unchanged ones from the previous snapshot.
const notes: Record<string, NoteCache> = {};
const now = Date.now();
for (const file of files.filter(f => f.path.startsWith(POSTS_DIR) && extension(f.path) === "md")) {
  const cached = previous?.notes[file.path];
  if (cached?.sha === file.sha) { notes[file.path] = cached; continue; }
  const { publish, meta, body } = parseNote(await (await blob(file.sha)).text(), file.path);
  notes[file.path] = publish
    ? { sha: file.sha, publish, meta, body, publishedAt: cached?.publishedAt ?? now }
    : { sha: file.sha, publish };
}

// Build published posts with unique slugs.
const used = new Set<string>();
const drafts = Object.entries(notes).filter(([, note]) => note.publish).map(([path, note]) => {
  const meta = note.meta ?? {};
  const title = typeof meta.title === "string" && meta.title.trim() ? meta.title.trim() : basename(path).replace(/\.md$/i, "");
  let slug = slugify(typeof meta.slug === "string" && meta.slug.trim() ? meta.slug : title);
  for (let n = 2; used.has(slug); n++) slug = `${slugify(title)}-${n}`;
  used.add(slug);
  const date = toTime(meta.date) ?? toTime(meta.created) ?? note.publishedAt ?? now;
  return { path, slug, title, date, body: note.body ?? "" };
});
const postByPath = new Map(drafts.map(post => [post.path.toLowerCase(), post]));

const assets = new Map<string, TreeEntry>();
function assetUrl(file: TreeEntry) {
  const name = `${file.sha}.${extension(file.path)}`;
  assets.set(name, file);
  return `?asset=${name}`;
}
const escapeLabel = (text: string) => text.replace(/[\[\]\\]/g, "\\$&");
const postUrl = (slug: string) => `?post=${slug}#${slug}`;

function transform(body: string, fromPath: string) {
  // Leave fenced and inline code untouched.
  return body.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`)/).map((part, index) => {
    if (index % 2) return part;
    return part
      .replace(/%%[\s\S]*?%%/g, "")
      .replace(/(!?)\[\[([^\]|#^]+)([#^][^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, embed, target, _anchor, alias) => {
        const name = String(target).trim();
        const label = (alias && !/^\d+(x\d+)?$/.test(alias.trim()) ? alias.trim() : basename(name).replace(/\.md$/i, ""));
        const file = resolve(name, fromPath, IMAGE_EXT.has(extension(name)) ? "" : "md");
        if (file && IMAGE_EXT.has(extension(file.path))) return `![${escapeLabel(alias && label === alias.trim() ? label : basename(file.path).replace(/\.[^.]+$/, ""))}](${assetUrl(file)})`;
        const post = file && postByPath.get(file.path.toLowerCase());
        if (post) return `[${escapeLabel(alias?.trim() || post.title)}](${postUrl(post.slug)})`;
        return embed ? "" : label;
      })
      .replace(/!\[([^\]]*)\]\(\s*(<[^>]+>|[^)\s]+)(\s+"[^"]*")?\s*\)/g, (match, alt, url) => {
        if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\?)/i.test(url)) return match;
        const file = resolve(url, fromPath);
        return file && IMAGE_EXT.has(extension(file.path)) ? `![${alt}](${assetUrl(file)})` : "";
      });
  }).join("");
}

const posts: Post[] = drafts
  .map(post => ({ slug: post.slug, title: post.title, date: post.date, path: post.path, content: transform(post.body, post.path) }))
  .sort((a, b) => b.date - a.date || a.slug.localeCompare(b.slug));

// Store referenced images by content hash and remove ones no longer used.
mkdirSync(ASSETS, { recursive: true });
for (const [name, file] of assets) {
  if (existsSync(`${ASSETS}/${name}`)) continue;
  if ((file.size ?? 0) > MAX_ASSET_BYTES) { log(`Skipping ${file.path}: larger than ${MAX_ASSET_BYTES} bytes`); continue; }
  writeFileSync(`${ASSETS}/${name}`, new Uint8Array(await (await blob(file.sha)).arrayBuffer()));
}
for (const name of readdirSync(ASSETS)) if (!assets.has(name)) unlinkSync(`${ASSETS}/${name}`);

const site: Site = { version: VERSION, commit, syncedAt: now, posts, notes };
writeFileSync(SITE, JSON.stringify(site));
log(`Synced ${commit}: ${posts.length} published post(s), ${assets.size} image(s)`);
