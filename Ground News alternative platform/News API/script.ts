import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

type Bias = "left" | "lean_left" | "center" | "lean_right" | "right";

interface Row {
  id: string;
  cluster_id: string;
  source: string;
  bias: Bias;
  title: string;
  link: string;
  published: number;
  summary: string;
}

function respond(status: number, body: unknown) {
  const json = JSON.stringify(body);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Service Unavailable"}\r\n` +
      `Content-Type: application/json; charset=utf-8\r\n` +
      `Cache-Control: public, max-age=120\r\n` +
      `Content-Length: ${Buffer.byteLength(json)}\r\n\r\n` +
      json,
  );
}

const DB_PATH = "/storage/news/news.db";
if (!existsSync(DB_PATH)) {
  respond(503, { error: "No data yet. The ingestion step has not run." });
  process.exit(0);
}

const db = new Database(DB_PATH, { readonly: true });
const rows = db.prepare("SELECT * FROM articles ORDER BY published DESC").all() as Row[];
const meta = Object.fromEntries(
  (db.prepare("SELECT key, value FROM meta").all() as { key: string; value: string }[]).map((r) => [r.key, r.value]),
);
db.close();

const byCluster = new Map<string, Row[]>();
for (const r of rows) {
  const list = byCluster.get(r.cluster_id) ?? [];
  list.push(r);
  byCluster.set(r.cluster_id, list);
}

const BIASES: Bias[] = ["left", "lean_left", "center", "lean_right", "right"];

const stories = [...byCluster.entries()].map(([id, arts]) => {
  const counts = Object.fromEntries(BIASES.map((b) => [b, 0])) as Record<Bias, number>;
  const sources = new Set<string>();
  for (const a of arts) {
    if (!sources.has(a.source)) counts[a.bias]++;
    sources.add(a.source);
  }
  const total = sources.size;
  const left = counts.left + counts.lean_left;
  const right = counts.right + counts.lean_right;
  const rated = left + counts.center + right;
  let blindspot: "left" | "right" | null = null;
  if (total >= 4 && rated >= 4) {
    if (left / rated <= 0.15) blindspot = "left";
    else if (right / rated <= 0.15) blindspot = "right";
  }
  // Prefer a center outlet's headline as the least-slanted story title.
  const lead =
    arts.find((a) => a.bias === "center") ??
    arts.find((a) => a.bias === "lean_left" || a.bias === "lean_right") ??
    arts[0];
  const updated = Math.max(...arts.map((a) => a.published));
  return {
    id,
    title: lead.title,
    summary: arts.map((a) => a.summary).find((s) => s.length > 40) ?? lead.summary,
    updated,
    total,
    counts,
    blindspot,
    articles: arts
      .sort((a, b) => b.published - a.published)
      .map((a) => ({ source: a.source, bias: a.bias, title: a.title, link: a.link, published: a.published })),
  };
});

stories.sort((a, b) => b.total - a.total || b.updated - a.updated);

respond(200, {
  generatedAt: Number(meta.generated_at ?? 0),
  sourceCount: Number(meta.source_count ?? 0),
  articleCount: rows.length,
  stories: stories.slice(0, 400),
});
