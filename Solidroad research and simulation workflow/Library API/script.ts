import { Database } from "bun:sqlite";
import { parseRequest, respond } from "./http";

const DB_PATH = "/storage/solidroad/db.sqlite";

const req = parseRequest(await Bun.stdin.text());

if (!(await Bun.file(DB_PATH).exists())) {
  respond(200, { scenarios: [], runs: [] });
  process.exit(0);
}

const db = new Database(DB_PATH, { readonly: true });
db.exec("PRAGMA busy_timeout = 5000;");

const runId = req.query.get("run");
if (runId) {
  const row = db
    .query(
      `SELECT id, scenario_id, participant_type, participant_name, created_at,
              transcript_json, score_json, overall FROM runs WHERE id = ?`
    )
    .get(runId) as Record<string, string | number> | null;
  if (!row) {
    respond(404, { error: "run not found" });
    process.exit(0);
  }
  respond(200, {
    id: row.id,
    scenarioId: row.scenario_id,
    participant: { type: row.participant_type, name: row.participant_name },
    createdAt: row.created_at,
    overall: row.overall,
    transcript: JSON.parse(row.transcript_json as string),
    score: JSON.parse(row.score_json as string),
  });
  process.exit(0);
}

const scenarios = (
  db
    .query(
      `SELECT id, title, channel, difficulty, language, persona_json, situation,
              goal, rubric_json FROM scenarios ORDER BY difficulty, title`
    )
    .all() as Record<string, string>[]
).map((r) => ({
  id: r.id,
  title: r.title,
  channel: r.channel,
  difficulty: r.difficulty,
  language: r.language,
  persona: JSON.parse(r.persona_json),
  situation: r.situation,
  goal: r.goal,
  rubric: JSON.parse(r.rubric_json),
}));

const runs = (
  db
    .query(
      `SELECT id, scenario_id, participant_type, participant_name, created_at,
              score_json, overall FROM runs ORDER BY created_at DESC LIMIT 300`
    )
    .all() as Record<string, string | number>[]
).map((r) => ({
  id: r.id,
  scenarioId: r.scenario_id,
  participant: { type: r.participant_type, name: r.participant_name },
  createdAt: r.created_at,
  overall: r.overall,
  criteria: (JSON.parse(r.score_json as string).criteria ?? []).map(
    (c: { id: string; score: number }) => ({ id: c.id, score: c.score })
  ),
}));

respond(200, { scenarios, runs });
