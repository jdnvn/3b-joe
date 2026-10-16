import { createAnthropic } from "@ai-sdk/anthropic";
import { streamText } from "ai";
import { z } from "zod";
import { openDb } from "./db";
import { parseRequest, respond } from "./http";

type Criterion = { id: string; name: string; weight: number; description: string };
type TranscriptTurn = { role: "customer" | "rep"; text: string };

const BodySchema = z.object({
  scenarioId: z.string(),
  participant: z.object({
    type: z.enum(["human", "ai"]),
    name: z.string().min(1),
  }),
  transcript: z
    .array(z.object({ role: z.enum(["customer", "rep"]), text: z.string() }))
    .min(2),
});

const req = parseRequest(await Bun.stdin.text());
if (req.method !== "POST") {
  respond(405, { error: "POST only" });
  process.exit(0);
}

const parsed = BodySchema.safeParse(JSON.parse(req.body || "{}"));
if (!parsed.success) {
  respond(400, { error: parsed.error.message });
  process.exit(0);
}
const { scenarioId, participant, transcript } = parsed.data;

const db = openDb();
const scenario = db
  .query(
    `SELECT id, title, situation, hidden_context, goal, ideal_resolution, rubric_json
     FROM scenarios WHERE id = ?`
  )
  .get(scenarioId) as Record<string, string> | null;
if (!scenario) {
  respond(404, { error: `unknown scenario: ${scenarioId}` });
  process.exit(0);
}
const rubric = JSON.parse(scenario.rubric_json) as Criterion[];

const anthropic = createAnthropic({
  baseURL: process.env.ANTHROPIC_BASE_URL,
  apiKey: "set-by-connector",
});

const ScoreSchema = z.object({
  criteria: z.array(
    z.object({
      id: z.string(),
      score: z.number().min(0).max(100),
      evidence: z.array(z.string()).max(3),
      coaching: z.string(),
    })
  ),
  summary: z.string(),
  headlineCoachingPoint: z.string(),
});

const conversation = transcript
  .map((t: TranscriptTurn) => `${t.role === "rep" ? "REP" : "CUSTOMER"}: ${t.text}`)
  .join("\n\n");

const result = streamText({
  model: anthropic("claude-sonnet-5"),
  onError: ({ error }) => {
    console.error("grader stream error:", error);
  },
  system: [
    "You are a strict, fair QA grader for a customer support team at Tines, a workflow automation platform.",
    "Score the REP only. The CUSTOMER is a simulation.",
    "Score each rubric criterion 0-100. 90+ means exemplary, 70-89 solid, 50-69 mixed, below 50 a real gap. Do not cluster everything at 75.",
    "Evidence must be short verbatim quotes from the transcript. Coaching must be specific and actionable, not generic praise.",
    "Return one entry per rubric criterion, using the criterion ids exactly.",
    "Respond with a single JSON object and nothing else, matching:",
    '{ "criteria": [{ "id": string, "score": number, "evidence": string[], "coaching": string }], "summary": string, "headlineCoachingPoint": string }',
  ].join("\n"),
  prompt: [
    `Scenario: ${scenario.title}`,
    `Situation: ${scenario.situation}`,
    `Customer's goal: ${scenario.goal}`,
    `Root cause the rep should have uncovered (hidden from the rep): ${scenario.hidden_context}`,
    `What an ideal handling looks like: ${scenario.ideal_resolution}`,
    "",
    "Rubric:",
    ...rubric.map((c) => `- ${c.id} (${c.name}, weight ${c.weight}): ${c.description}`),
    "",
    "Transcript:",
    conversation,
  ].join("\n"),
});
// Models occasionally add a stray trailing brace or wrap the JSON in prose, so
// extract the first balanced object instead of parsing the raw text.
function extractJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  if (start < 0) throw new Error("no JSON object in grader output");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
    } else if (ch === "\\" && inString) {
      escaped = true;
    } else if (ch === '"') {
      inString = !inString;
    } else if (!inString) {
      if (ch === "{") depth++;
      if (ch === "}" && --depth === 0) {
        return JSON.parse(text.slice(start, i + 1));
      }
    }
  }
  throw new Error("unbalanced JSON object in grader output");
}

const score = ScoreSchema.parse(extractJsonObject(await result.text));

const byId = new Map(score.criteria.map((c) => [c.id, c]));
const missing = rubric.filter((c) => !byId.has(c.id));
if (missing.length > 0) {
  throw new Error(`grader omitted criteria: ${missing.map((c) => c.id).join(", ")}`);
}
const totalWeight = rubric.reduce((sum, c) => sum + c.weight, 0);
const overall =
  Math.round(
    (rubric.reduce((sum, c) => sum + c.weight * byId.get(c.id)!.score, 0) / totalWeight) * 10
  ) / 10;

const runId = crypto.randomUUID();
const createdAt = new Date().toISOString();
const scoreJson = JSON.stringify({
  criteria: rubric.map((c) => ({ ...byId.get(c.id)!, name: c.name, weight: c.weight })),
  summary: score.summary,
  headlineCoachingPoint: score.headlineCoachingPoint,
});

db.prepare(
  `INSERT INTO runs (id, scenario_id, participant_type, participant_name, created_at,
     transcript_json, score_json, overall)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
).run(
  runId,
  scenarioId,
  participant.type,
  participant.name,
  createdAt,
  JSON.stringify(transcript),
  scoreJson,
  overall
);

respond(200, {
  runId,
  scenarioId,
  participant,
  createdAt,
  overall,
  score: JSON.parse(scoreJson),
});
