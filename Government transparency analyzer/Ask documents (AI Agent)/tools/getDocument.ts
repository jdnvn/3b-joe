import { tool } from "ai";
import { z } from "zod";
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

export default tool({
  description: "Fetch a document's metadata, AI analysis, and extracted text by its documentId.",
  inputSchema: z.object({
    documentId: z.string().describe("The document id from searchDocuments or listFlaggedDocuments"),
    maxTextChars: z.number().int().min(0).max(60000).default(20000).describe("How much extracted text to include"),
  }),
  execute: async ({ documentId, maxTextChars }) => {
    const db = new Database("/storage/foia/foia.db", { readonly: true });
    const doc = db
      .query(
        `SELECT id, source, title, page_url, doc_url, published, status, text_path, text_chars,
                summary, interest_score, flags, analyzed_at FROM documents WHERE id=?`,
      )
      .get(documentId) as Record<string, unknown> | null;
    if (!doc) return { error: "No document with that id" };
    let text: string | null = null;
    if (maxTextChars > 0 && doc.text_path && existsSync(doc.text_path as string)) {
      text = (await Bun.file(doc.text_path as string).text()).slice(0, maxTextChars);
    }
    return {
      ...doc,
      text_path: undefined,
      flags: doc.flags ? JSON.parse(doc.flags as string) : [],
      text,
    };
  },
});
