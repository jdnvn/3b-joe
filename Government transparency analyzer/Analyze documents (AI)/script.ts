import Anthropic from "@anthropic-ai/sdk";
import { Database } from "bun:sqlite";

const DOCS_PER_RUN = 3;
const db = new Database("/storage/foia/foia.db");

const pending = db
  .query("SELECT id, source, title, doc_url, published, text_path, pdf_path FROM documents WHERE status='pending' ORDER BY fetched_at LIMIT ?")
  .all(DOCS_PER_RUN) as {
  id: string; source: string; title: string; doc_url: string; published: string | null;
  text_path: string | null; pdf_path: string | null;
}[];

if (pending.length === 0) {
  console.error("No pending documents; stopping loop.");
  process.exit(0); // empty stdout ends the self-loop
}

const client = new Anthropic({ apiKey: "set-by-connector", baseURL: process.env.ANTHROPIC_BASE_URL?.replace(/\/v1\/?$/, "") });

const SYSTEM = `You are an investigative analyst reviewing US government documents released under FOIA or published in the Federal Register.

Your job: identify anything suggesting the government broke the law, exceeded its legal authority, or engaged in questionably legal, unethical, or historically significant conduct. Examples: warrantless surveillance, civil-liberties violations, cover-ups, misleading Congress or courts, extrajudicial actions, improper targeting of citizens, destruction of records, constitutional overreach, conflicts of interest.

Be rigorous and skeptical in both directions: do not manufacture scandal from routine bureaucracy, but do not gloss over genuinely concerning material. Heavily redacted or fragmentary text should lower your confidence, and OCR artifacts should be ignored.

Respond with ONLY a JSON object, no markdown fences:
{
  "summary": "2-4 sentence plain-language summary of what the document is and says",
  "interest_score": 0-100,
  "flags": [
    {
      "category": "one of: surveillance, civil_liberties, cover_up, misleading_officials, extrajudicial_action, records_destruction, constitutional_overreach, conflict_of_interest, other",
      "severity": "low | medium | high",
      "claim": "one-sentence description of the concerning conduct",
      "evidence": "short direct quote or close paraphrase from the document",
      "explanation": "why this is legally or ethically questionable, including relevant law if known"
    }
  ]
}
interest_score guide: 0-20 routine/administrative, 21-50 historically interesting, 51-80 notable questionable conduct, 81-100 strong evidence of illegality. Empty flags array is the correct answer for routine documents.`;

let analyzed = 0;
let errors = 0;

for (const doc of pending) {
  try {
    const meta = `Source: ${doc.source}\nTitle: ${doc.title}\nPublished: ${doc.published ?? "unknown"}\nURL: ${doc.doc_url}`;
    let content: Anthropic.ContentBlockParam[];
    if (doc.pdf_path) {
      const bytes = await Bun.file(doc.pdf_path).arrayBuffer();
      content = [
        { type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(bytes).toString("base64") } },
        { type: "text", text: `${meta}\n\nThe attached PDF is a scanned government document (possibly trimmed to its first pages). Analyze it.` },
      ];
    } else {
      const text = await Bun.file(doc.text_path!).text();
      content = [{ type: "text", text: `${meta}\n\nDocument text (may contain OCR artifacts):\n${text}` }];
    }
    const stream = client.messages.stream({
      model: "claude-sonnet-5",
      max_tokens: 3000,
      system: SYSTEM,
      messages: [{ role: "user", content }],
    });
    const msg = await stream.finalMessage();
    const raw = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const start = raw.indexOf("{");
    const end = raw.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("No JSON object in model response");
    const parsed = JSON.parse(raw.slice(start, end + 1));
    if (typeof parsed.summary !== "string" || typeof parsed.interest_score !== "number" || !Array.isArray(parsed.flags)) {
      throw new Error("Model response missing required fields");
    }
    db.run(
      "UPDATE documents SET status='analyzed', summary=?, interest_score=?, flags=?, analyzed_at=?, error=NULL WHERE id=?",
      [parsed.summary, Math.round(parsed.interest_score), JSON.stringify(parsed.flags), new Date().toISOString(), doc.id],
    );
    analyzed++;
    console.error(`Analyzed ${doc.id} (${doc.title.slice(0, 60)}) score=${parsed.interest_score}`);
  } catch (e) {
    errors++;
    db.run("UPDATE documents SET status='error', error=? WHERE id=?", [String(e).slice(0, 500), doc.id]);
    console.error(`Failed ${doc.id}: ${e}`);
  }
}

const remaining = (db.query("SELECT COUNT(*) AS n FROM documents WHERE status='pending'").get() as { n: number }).n;
if (remaining > 0) {
  console.log(JSON.stringify({ analyzed, errors, remaining })); // non-empty output continues the self-loop
} else {
  console.error(JSON.stringify({ analyzed, errors, remaining: 0 }));
}
