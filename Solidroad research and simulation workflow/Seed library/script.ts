import { mkdirSync } from "node:fs";
import { openDb } from "./db";
import { SCENARIOS } from "./scenarios";

mkdirSync("/storage/solidroad", { recursive: true });
const db = openDb();

const upsert = db.prepare(`
  INSERT INTO scenarios (id, title, channel, difficulty, language, persona_json,
    situation, hidden_context, goal, ideal_resolution, rubric_json)
  VALUES ($id, $title, $channel, $difficulty, $language, $persona, $situation,
    $hidden, $goal, $ideal, $rubric)
  ON CONFLICT(id) DO UPDATE SET
    title = excluded.title, channel = excluded.channel,
    difficulty = excluded.difficulty, language = excluded.language,
    persona_json = excluded.persona_json, situation = excluded.situation,
    hidden_context = excluded.hidden_context, goal = excluded.goal,
    ideal_resolution = excluded.ideal_resolution, rubric_json = excluded.rubric_json
`);

db.transaction(() => {
  for (const s of SCENARIOS) {
    upsert.run({
      $id: s.id,
      $title: s.title,
      $channel: s.channel,
      $difficulty: s.difficulty,
      $language: s.language,
      $persona: JSON.stringify(s.persona),
      $situation: s.situation,
      $hidden: s.hiddenContext,
      $goal: s.goal,
      $ideal: s.idealResolution,
      $rubric: JSON.stringify(s.rubric),
    });
  }
})();

const count = db.query("SELECT COUNT(*) AS n FROM scenarios").get() as { n: number };
console.log(JSON.stringify({ seeded: SCENARIOS.length, scenarios: count.n }));
