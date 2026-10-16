import { Database } from "bun:sqlite";

export const DB_PATH = "/storage/solidroad/db.sqlite";

export function openDb(readonly = false): Database {
  const db = new Database(DB_PATH, readonly ? { readonly: true } : { create: true });
  // Readers mount the volume read-only and cannot create WAL side files, so the
  // database stays on a rollback journal.
  db.exec("PRAGMA journal_mode = DELETE; PRAGMA busy_timeout = 5000;");
  if (!readonly) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS scenarios (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        channel TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        language TEXT NOT NULL,
        persona_json TEXT NOT NULL,
        situation TEXT NOT NULL,
        hidden_context TEXT NOT NULL,
        goal TEXT NOT NULL,
        ideal_resolution TEXT NOT NULL,
        rubric_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        scenario_id TEXT NOT NULL,
        participant_type TEXT NOT NULL,
        participant_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        transcript_json TEXT NOT NULL,
        score_json TEXT NOT NULL,
        overall REAL NOT NULL
      );
      CREATE INDEX IF NOT EXISTS runs_scenario ON runs (scenario_id);
    `);
  }
  return db;
}
