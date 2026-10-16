import { readdir } from "node:fs/promises";

const DIMENSIONS = 512;
const MODEL = "text-embedding-3-small";
const VOLUME = "/storage/dwarkesh_transcripts";
const BASE = (process.env.OPENAI_BASE_URL ?? "https://api.openai.com").replace(/\/+$/, "").replace(/\/v1$/, "");

type Chunk = { text: string; speaker: string; section: string; seconds: number };
type Meta = { slug: string; title: string; url: string; date: string; youtube: string | null; chunks: number };

function respond(status: string, payload: unknown): never {
  const body = JSON.stringify(payload);
  process.stdout.write(
    `HTTP/1.1 ${status}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`
  );
  process.exit(0);
}

function stamp(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

const raw = await Bun.stdin.text();
const requestLine = raw.slice(0, raw.indexOf("\r\n"));
const target = requestLine.split(" ")[1] ?? "/";
const params = new URL(target, "http://local").searchParams;
const query = (params.get("q") ?? "").trim();
const limit = Math.min(Number(params.get("limit") ?? 12) || 12, 50);
const slugFilter = params.get("episode");

const stored = (await readdir(VOLUME, { withFileTypes: true }).catch(() => []))
  .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
  .map((entry) => entry.name);

const metas = (
  await Promise.all(
    stored.map((slug) =>
      Bun.file(`${VOLUME}/${slug}/meta.json`)
        .json()
        .catch(() => null) as Promise<Meta | null>
    )
  )
).filter((meta): meta is Meta => !!meta && meta.chunks > 0);

const episodes = metas.map((meta) => meta.slug);

if (!query) {
  const listed = [...metas].sort((a, b) => b.date.localeCompare(a.date));
  respond("200 OK", {
    query: "",
    episodes: listed.map(({ slug, title, url, date, chunks }) => ({ slug, title, url, date, chunks })),
    passages: listed.reduce((sum, meta) => sum + meta.chunks, 0),
    results: [],
  });
}

const embedding = await fetch(`${BASE}/v1/embeddings`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer placeholder" },
  body: JSON.stringify({ model: MODEL, dimensions: DIMENSIONS, input: query }),
});
if (!embedding.ok) throw new Error(`embeddings ${embedding.status}: ${await embedding.text()}`);
const vector = new Float32Array((await embedding.json()).data[0].embedding);
let norm = 0;
for (const v of vector) norm += v * v;
norm = Math.sqrt(norm) || 1;
for (let i = 0; i < vector.length; i++) vector[i] /= norm;

type Hit = { score: number; meta: Meta; chunk: Chunk };
const hits: Hit[] = [];

for (const meta of metas) {
  const slug = meta.slug;
  if (slugFilter && slug !== slugFilter) continue;
  const chunks = (await Bun.file(`${VOLUME}/${slug}/chunks.json`).json()) as Chunk[];
  const buffer = await Bun.file(`${VOLUME}/${slug}/vectors.bin`).arrayBuffer();
  const matrix = new Float32Array(buffer);

  for (let i = 0; i < chunks.length; i++) {
    let score = 0;
    const offset = i * DIMENSIONS;
    for (let d = 0; d < DIMENSIONS; d++) score += matrix[offset + d] * vector[d];
    hits.push({ score, meta, chunk: chunks[i] });
  }
}

hits.sort((a, b) => b.score - a.score);

respond("200 OK", {
  query,
  passages: hits.length,
  episodes_searched: slugFilter ? 1 : episodes.length,
  results: hits.slice(0, limit).map(({ score, meta, chunk }) => ({
    score: Number(score.toFixed(4)),
    text: chunk.text,
    speaker: chunk.speaker,
    chapter: chunk.section,
    timestamp: stamp(chunk.seconds),
    seconds: chunk.seconds,
    episode: { slug: meta.slug, title: meta.title, date: meta.date, url: meta.url },
    watch: meta.youtube ? `https://youtu.be/${meta.youtube}?t=${chunk.seconds}` : null,
  })),
});
