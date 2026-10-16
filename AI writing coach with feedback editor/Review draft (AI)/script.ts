import { Database } from "bun:sqlite";
import { streamText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { z } from "zod";

const raw = await Bun.stdin.text();

function parseRequest(input: string) {
  const m = input.match(/\r?\n\r?\n/);
  const head = m ? input.slice(0, m.index) : input;
  const body = m ? input.slice(m.index! + m[0].length) : "";
  const lines = head.split(/\r?\n/);
  const [method = "GET"] = lines[0]?.split(" ") ?? [];
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim();
  }
  return { method, headers, body };
}

function respond(status: number, data: unknown): never {
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}\r\ncontent-type: application/json\r\n\r\n${JSON.stringify(data)}`
  );
  process.exit(0);
}

const req = parseRequest(raw);
const user = req.headers["x-3b-authenticated-email"];
if (!user) respond(401, { error: "Not authenticated" });
if (req.method !== "POST") respond(405, { error: "Method not allowed" });

let payload: { draftId?: string };
try {
  payload = JSON.parse(req.body);
} catch {
  respond(400, { error: "Invalid JSON body" });
}
if (!payload.draftId) respond(400, { error: "draftId is required" });

const db = new Database("/storage/blog/blog.db");
const draft = db
  .query("SELECT * FROM drafts WHERE id = ? AND user = ?")
  .get(payload.draftId, user) as any;
if (!draft) respond(404, { error: "Draft not found" });
if (!draft.content.trim()) respond(400, { error: "Draft is empty" });

// Earlier writing gives the model the author's real voice so feedback preserves it.
const samples = db
  .query(
    "SELECT title, content FROM drafts WHERE user = ? AND id != ? AND length(content) > 400 ORDER BY updated_at DESC LIMIT 3"
  )
  .all(user, draft.id) as any[];

const ReviewSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  comments: z.array(
    z.object({
      quote: z.string(),
      type: z.enum(["clarity", "vague", "fluff", "run-on", "elaborate", "example", "structure", "praise"]),
      comment: z.string(),
      suggestion: z.string().nullable(),
    })
  ),
});

const system = `You are an incisive but supportive writing coach reviewing a blog draft, the way a great editor marks up a manuscript. Your job is to guide the author's own writing toward clarity and signal — NEVER to rewrite it into generic, sanded-down AI prose. Preserve their voice, rhythm, and personality completely.

The author tends to draft by voice-transcribing freeform thoughts. The raw material is honest and interesting, but a reader without the author's context can get lost. Focus on:
- Vague claims that need to be made concrete
- Places where an example, anecdote, or elaboration would land the point ("elaborate" / "example") — but use these sparingly, only where they matter most
- Run-on sentences and transcription artifacts that muddy a good thought
- Low-signal fluff, hedging, and filler to cut
- Passages where a reader without context loses the thread (clarity, structure)
- A few genuine strengths worth keeping ("praise") — be specific, not flattering

Rules for comments:
- Each comment anchors to a "quote": an EXACT, verbatim, contiguous substring of the draft (including its punctuation and casing). Never paraphrase the quote. Keep quotes short — a phrase or one sentence.
- "comment" explains the issue and what the reader experiences, in a direct, human tone.
- "suggestion" is optional: a light-touch rework in the AUTHOR'S voice, or null. Prefer questions and directions ("what did this actually look like?") over full rewrites.
- 6 to 14 comments total. Prioritize the highest-leverage ones; do not nitpick every line.
- "summary" is 2-4 sentences on the overall piece: what it's trying to say, and the one or two biggest things standing between it and the reader.

Respond with ONLY a JSON object matching this shape, no markdown fences, no prose:
{"summary": string, "strengths": string[], "comments": [{"quote": string, "type": "clarity"|"vague"|"fluff"|"run-on"|"elaborate"|"example"|"structure"|"praise", "comment": string, "suggestion": string|null}]}`;

let prompt = "";
if (draft.subject || draft.tone) {
  prompt += `The author says this piece is about: ${draft.subject || "(not specified)"}\nThe tone/feel they're going for: ${draft.tone || "(not specified)"}\n\n`;
}
if (samples.length > 0) {
  prompt += `For voice calibration only (do not comment on these), here are earlier pieces by the same author:\n\n`;
  for (const s of samples) {
    prompt += `--- ${s.title || "Untitled"} ---\n${s.content.slice(0, 4000)}\n\n`;
  }
}
prompt += `Here is the draft to review:\n\n<draft>\n${draft.content}\n</draft>`;

const anthropic = createAnthropic({
  baseURL: process.env.ANTHROPIC_BASE_URL,
  apiKey: "set-by-connector",
});

const result = streamText({
  model: anthropic("claude-sonnet-4-5"),
  system,
  prompt,
  maxOutputTokens: 8000,
});
let text = "";
for await (const chunk of result.textStream) text += chunk;

const jsonStart = text.indexOf("{");
const jsonEnd = text.lastIndexOf("}");
if (jsonStart === -1 || jsonEnd === -1) {
  console.error("Model output was not JSON:", text.slice(0, 500));
  respond(502, { error: "The reviewer returned an unexpected response. Try again." });
}
let review: z.infer<typeof ReviewSchema>;
try {
  review = ReviewSchema.parse(JSON.parse(text.slice(jsonStart, jsonEnd + 1)));
} catch (e) {
  console.error("Failed to parse review:", e, text.slice(0, 500));
  respond(502, { error: "The reviewer returned an unexpected response. Try again." });
}

// Drop comments whose quote doesn't anchor to the draft; the UI can't place them.
const anchored = review.comments.filter((c) => draft.content.includes(c.quote));
const finalReview = { ...review, comments: anchored };

const reviewId = crypto.randomUUID();
const now = new Date().toISOString();
db.query(
  "INSERT INTO reviews (id, draft_id, user, review_json, content_snapshot, created_at) VALUES (?, ?, ?, ?, ?, ?)"
).run(reviewId, draft.id, user, JSON.stringify(finalReview), draft.content, now);

respond(200, { ...finalReview, id: reviewId, createdAt: now, contentSnapshot: draft.content });
