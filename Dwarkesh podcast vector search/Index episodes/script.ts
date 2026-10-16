import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { parsePost, youtubeId } from "./transcript";

const ARCHIVE = "https://www.dwarkesh.com/api/v1/archive";
const BASE = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com").replace(/\/+$/, "").replace(/\/v1$/, "");
const DIMENSIONS = 512;
const MODEL = "text-embedding-3-small";
const VOLUME = "/storage/dwarkesh_transcripts";
const CONCURRENCY = 4;
const MAX_PER_RUN = 20;
const MIN_CHARACTERS = 2000;
const INDEX_VERSION = 3;

type Post = { slug: string; type: string; post_date: string; title: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Substack rate-limits its JSON API fairly aggressively during a backfill.
async function substack(url: string): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url);
    if (response.ok) return response.json();
    if (response.status !== 429 || attempt === 5) throw new Error(`${url} → ${response.status}`);
    await sleep(2000 * 2 ** attempt);
  }
}

async function archive(): Promise<Post[]> {
  const posts: Post[] = [];
  const seen = new Set<string>();
  for (let offset = 0; offset < 600; offset += 12) {
    const page: Post[] = await substack(`${ARCHIVE}?sort=new&limit=12&offset=${offset}`);
    for (const post of page) {
      if (seen.has(post.slug)) continue;
      seen.add(post.slug);
      posts.push(post);
    }
    if (page.length < 12) break;
  }
  return posts;
}

async function embed(texts: string[]): Promise<Float32Array[]> {
  const vectors: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += 64) {
    const response = await fetch(`${BASE}/v1/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer placeholder" },
      body: JSON.stringify({ model: MODEL, dimensions: DIMENSIONS, input: texts.slice(i, i + 64) }),
    });
    if (!response.ok) throw new Error(`embeddings ${response.status}: ${await response.text()}`);
    const json = await response.json();
    for (const item of json.data.sort((a: any, b: any) => a.index - b.index)) {
      const vector = new Float32Array(item.embedding);
      let norm = 0;
      for (const v of vector) norm += v * v;
      norm = Math.sqrt(norm) || 1;
      for (let k = 0; k < vector.length; k++) vector[k] /= norm;
      vectors.push(vector);
    }
  }
  return vectors;
}

async function indexEpisode(post: Post) {
  const full = await substack(`https://www.dwarkesh.com/api/v1/posts/${post.slug}`);
  const html: string = full.body_html ?? "";

  const { kind, chunks } = parsePost(html);
  const characters = chunks.reduce((sum, chunk) => sum + chunk.text.length, 0);

  const dir = `${VOLUME}/${post.slug}`;
  const staging = `${VOLUME}/.staging-${post.slug}`;
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });

  const meta = {
    slug: post.slug,
    title: full.title,
    subtitle: full.subtitle ?? "",
    url: full.canonical_url ?? `https://www.dwarkesh.com/p/${post.slug}`,
    date: full.post_date,
    youtube: youtubeId(html),
    version: INDEX_VERSION,
    dimensions: DIMENSIONS,
    model: MODEL,
    indexed_at: new Date().toISOString(),
  };

  const publish = async () => {
    await rm(dir, { recursive: true, force: true });
    await rename(staging, dir);
  };

  // Episodes published before Dwarkesh posted transcripts carry only show notes.
  if (characters < MIN_CHARACTERS) {
    await Bun.write(`${staging}/meta.json`, JSON.stringify({ ...meta, kind: "no-transcript", chunks: 0 }));
    await publish();
    return { slug: post.slug, title: full.title, kind: "no-transcript", chunks: 0 };
  }

  const vectors = await embed(chunks.map((c) => c.text));

  const matrix = new Float32Array(chunks.length * DIMENSIONS);
  vectors.forEach((vector, i) => matrix.set(vector, i * DIMENSIONS));

  await Bun.write(`${staging}/vectors.bin`, matrix.buffer);
  await Bun.write(`${staging}/chunks.json`, JSON.stringify(chunks));
  await Bun.write(`${staging}/meta.json`, JSON.stringify({ ...meta, kind, chunks: chunks.length }));
  await publish();
  return { slug: post.slug, title: full.title, kind, chunks: chunks.length };
}

async function isCurrent(slug: string): Promise<boolean> {
  const meta = await Bun.file(`${VOLUME}/${slug}/meta.json`)
    .json()
    .catch(() => null);
  if (!meta) return false;
  if (meta.version !== INDEX_VERSION || meta.dimensions !== DIMENSIONS || meta.model !== MODEL) return false;
  return meta.kind === "no-transcript" || meta.chunks >= 3;
}

const requested: string[] = await Bun.stdin
  .text()
  .then((raw) => (raw.trim() ? JSON.parse(raw).slugs ?? [] : []))
  .catch(() => []);

const stored = (await readdir(VOLUME, { withFileTypes: true }).catch(() => []))
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);

const current = new Set<string>();
for (const slug of stored) if (await isCurrent(slug)) current.add(slug);

const episodes = (await archive()).filter((post) => post.type === "podcast");
const pending = requested.length
  ? episodes.filter((post) => requested.includes(post.slug))
  : episodes.filter((post) => !current.has(post.slug));
const batch = pending.slice(0, MAX_PER_RUN);

console.error(`${episodes.length} episodes, ${current.size} indexed, ${pending.length} pending, doing ${batch.length}`);

const indexed: unknown[] = [];
const failed: unknown[] = [];
const queue = [...batch];

await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) {
      const post = queue.shift()!;
      try {
        indexed.push(await indexEpisode(post));
        console.error(`done ${post.slug}`);
      } catch (error) {
        failed.push({ slug: post.slug, error: String(error) });
        console.error(`failed ${post.slug}: ${error}`);
      }
    }
  })
);

console.log(
  JSON.stringify({
    episodes_total: episodes.length,
    already_indexed: current.size,
    indexed,
    failed,
    remaining: pending.length - batch.length,
  })
);

if (failed.length) process.exit(1);
