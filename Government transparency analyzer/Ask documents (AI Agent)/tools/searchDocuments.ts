import { tool } from "ai";
import { z } from "zod";
import { Database } from "bun:sqlite";

async function embedQuery(query: string): Promise<Float32Array> {
  const res = await fetch(`${process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"}/embeddings`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer set-by-connector" },
    body: JSON.stringify({ model: "text-embedding-3-small", input: query }),
  });
  if (!res.ok) throw new Error(`Embeddings API ${res.status}`);
  const data = (await res.json()) as { data: { embedding: number[] }[] };
  return Float32Array.from(data.data[0].embedding);
}

export default tool({
  description:
    "Semantic search over all archived government document chunks. Returns the most similar passages with their document metadata.",
  inputSchema: z.object({
    query: z.string().describe("Natural-language search query"),
    limit: z.number().int().min(1).max(20).default(8).describe("Number of passages to return"),
  }),
  execute: async ({ query, limit }) => {
    const q = await embedQuery(query);
    const db = new Database("/storage/foia/foia.db", { readonly: true });
    const rows = db
      .query(
        `SELECT c.doc_id, c.seq, c.text, c.embedding, d.title, d.source, d.page_url, d.doc_url, d.interest_score
         FROM chunks c JOIN documents d ON d.id = c.doc_id`,
      )
      .all() as { doc_id: string; seq: number; text: string; embedding: Uint8Array; title: string; source: string; page_url: string | null; doc_url: string; interest_score: number | null }[];
    const scored = rows.map((r) => {
      const v = new Float32Array(r.embedding.buffer, r.embedding.byteOffset, r.embedding.byteLength / 4);
      let dot = 0, na = 0, nb = 0;
      for (let i = 0; i < v.length; i++) {
        dot += v[i] * q[i]; na += v[i] * v[i]; nb += q[i] * q[i];
      }
      return { r, score: dot / (Math.sqrt(na) * Math.sqrt(nb) || 1) };
    });
    scored.sort((a, b) => b.score - a.score);
    return {
      totalChunksSearched: rows.length,
      results: scored.slice(0, limit).map(({ r, score }) => ({
        similarity: Number(score.toFixed(3)),
        documentId: r.doc_id,
        title: r.title,
        source: r.source,
        link: r.page_url ?? r.doc_url,
        interestScore: r.interest_score,
        passage: r.text.slice(0, 1200),
      })),
    };
  },
});
