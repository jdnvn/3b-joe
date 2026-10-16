import { Database } from "bun:sqlite";

const DB_PATH = "/storage/solidroad/db.sqlite";

export type ScenarioRow = {
  id: string;
  title: string;
  channel: string;
  difficulty: string;
  language: string;
  persona_json: string;
  situation: string;
  hidden_context: string;
  goal: string;
};

export function loadScenario(id: string): ScenarioRow {
  const db = new Database(DB_PATH, { readonly: true });
  db.exec("PRAGMA busy_timeout = 5000;");
  const row = db
    .query(
      `SELECT id, title, channel, difficulty, language, persona_json, situation,
              hidden_context, goal FROM scenarios WHERE id = ?`
    )
    .get(id) as ScenarioRow | null;
  db.close();
  if (!row) throw new Error(`unknown scenario: ${id}`);
  return row;
}

export function simulationBrief(row: ScenarioRow): string {
  const persona = JSON.parse(row.persona_json) as {
    name: string;
    role: string;
    company: string;
    mood: string;
    style: string;
  };
  return [
    "<simulation_brief>",
    `Channel: ${row.channel}`,
    `Difficulty: ${row.difficulty}`,
    `Language: ${row.language}`,
    `You are ${persona.name}, ${persona.role} at ${persona.company}.`,
    `Mood: ${persona.mood}`,
    `How you communicate: ${persona.style}`,
    `Your situation: ${row.situation}`,
    `What you want out of this contact: ${row.goal}`,
    `Facts you are holding back (reveal only when asked a question that would surface them): ${row.hidden_context}`,
    "The company you are contacting is Tines, a workflow automation and case management platform.",
    "</simulation_brief>",
  ].join("\n");
}
