import { Database } from "bun:sqlite";

const DOCS_PER_RUN = 10;
const CHUNK_CHARS = 2000;
const CHUNK_OVERLAP = 200;
const MAX_CHUNKS_PER_DOC = 60;
const EMBED_MODEL = "text-embedding-3-small";
const EMBED_BATCH = 64;

const db = new Database("/storage/foia/foia.db");
db.run(`CREATE TABLE IF NOT EXISTS chunks (
  doc_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  text TEXT NOT NULL,
  embedding BLOB NOT NULL,
  PRIMARY KEY (doc_id, seq)
)`);

// Text docs are indexable immediately; scanned PDFs only once analysis produced a summary.
const docs = db
  .query(`SELECT id, title, source, text_path, text_chars, summary, flags FROM documents
          WHERE indexed=0 AND status NOT IN ('skipped_too_large')
            AND ((text_chars >= 200 AND text_path IS NOT NULL) OR (summary IS NOT NULL))
          ORDER BY fetched_at LIMIT ?`)
  .all(DOCS_PER_RUN) as {
  id: string; title: string; source: string; text_path: string | null;
  text_chars: number | null; summary: string | null; flags: string | null;
}[];

if (docs.length === 0) {
  console.error("Nothing to index; stopping loop.");
  process.exit(0); // empty stdout ends the self-loop
}

function chunk(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length && out.length < MAX_CHUNKS_PER_DOC; i += CHUNK_CHARS - CHUNK_OVERLAP) {
    const piece = text.slice(i, i + CHUNK_CHARS).trim();
    if (piece.length > 50) out.push(piece);
  }
  return out;
}

async function embed(texts: string[]): Promise<Float32Array[]> {
  const res = await fetch(`${process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"}/embeddings`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer set-by-connector" },
    body: JSON.stringify({ model: EMBED_MODEL, input: texts }),
  });
  if (!res.ok) throw new Error(`Embeddings API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { data: { index: number; embedding: number[] }[] };
  return data.data.sort((a, b) => a.index - b.index).map((d) => Float32Array.from(d.embedding));
}

let indexed = 0;
let totalChunks = 0;

for (const doc of docs) {
  try {
    let text = "";
    if (doc.text_path && (doc.text_chars ?? 0) >= 200) {
      text = await Bun.file(doc.text_path).text();
    } else if (doc.summary) {
      // Scanned PDFs have no OCR text, so index the AI analysis instead.
      const flags = doc.flags ? (JSON.parse(doc.flags) as { claim: string; evidence: string; explanation: string }[]) : [];
      text = doc.summary + "\n" + flags.map((f) => `${f.claim}\n${f.evidence}\n${f.explanation}`).join("\n");
    }
    const header = `Document: ${doc.title} (source: ${doc.source})\n`;
    const pieces = chunk(text).map((p) => header + p);
    db.run("DELETE FROM chunks WHERE doc_id=?", [doc.id]);
    for (let i = 0; i < pieces.length; i += EMBED_BATCH) {
      const batch = pieces.slice(i, i + EMBED_BATCH);
      const vecs = await embed(batch);
      const stmt = db.prepare("INSERT OR REPLACE INTO chunks (doc_id, seq, text, embedding) VALUES (?,?,?,?)");
      for (let j = 0; j < batch.length; j++) {
        stmt.run(doc.id, i + j, batch[j], Buffer.from(vecs[j].buffer));
      }
    }
    db.run("UPDATE documents SET indexed=1 WHERE id=?", [doc.id]);
    indexed++;
    totalChunks += pieces.length;
    console.error(`Indexed ${doc.id} (${doc.title.slice(0, 60)}): ${pieces.length} chunks`);
  } catch (e) {
    console.error(`Failed to index ${doc.id}: ${e}`);
    process.exitCode = 0;
  }
}

const remaining = (db.query(`SELECT COUNT(*) AS n FROM documents
  WHERE indexed=0 AND status NOT IN ('skipped_too_large')
    AND ((text_chars >= 200 AND text_path IS NOT NULL) OR (summary IS NOT NULL))`).get() as { n: number }).n;

if (indexed === 0 && remaining > 0) {
  // Every candidate failed this run; stop rather than loop on the same failures.
  console.error(JSON.stringify({ indexed, totalChunks, remaining }));
} else if (remaining > 0) {
  console.log(JSON.stringify({ indexed, totalChunks, remaining })); // continue the self-loop
} else {
  console.error(JSON.stringify({ indexed, totalChunks, remaining: 0 }));
}
