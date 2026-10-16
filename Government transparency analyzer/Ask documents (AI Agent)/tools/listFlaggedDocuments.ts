import { tool } from "ai";
import { z } from "zod";
import { Database } from "bun:sqlite";

export default tool({
  description:
    "List archived documents ranked by interest score (how legally questionable the AI analysis found them), optionally filtered by source or minimum score.",
  inputSchema: z.object({
    minScore: z.number().int().min(0).max(100).default(50).describe("Minimum interest score"),
    source: z.string().optional().describe("Filter to one source, e.g. 'FBI Vault' or 'NARA JFK Release'"),
    limit: z.number().int().min(1).max(50).default(15),
  }),
  execute: async ({ minScore, source, limit }) => {
    const db = new Database("/storage/foia/foia.db", { readonly: true });
    const rows = db
      .query(
        `SELECT id, source, title, page_url, doc_url, published, summary, interest_score, flags
         FROM documents WHERE status='analyzed' AND interest_score >= ?
         ${source ? "AND source = ?" : ""}
         ORDER BY interest_score DESC LIMIT ?`,
      )
      .all(...(source ? [minScore, source, limit] : [minScore, limit])) as Record<string, unknown>[];
    const sources = db.query("SELECT DISTINCT source FROM documents").all() as { source: string }[];
    return {
      availableSources: sources.map((s) => s.source),
      documents: rows.map((r) => ({
        ...r,
        flags: r.flags ? JSON.parse(r.flags as string) : [],
      })),
    };
  },
});
