import { Database } from "bun:sqlite";
import { GATEKEEPER_SCHEMA } from "./schema";

const raw = await Bun.stdin.text();
if (!raw.trim()) process.exit(0);

const { request_id, verdict } = JSON.parse(raw) as {
  request_id: string;
  verdict: { risk_score: number; risk_band: string; recommended_hours: number; recommendation: string; findings: string[]; summary: string };
};

const db = new Database("/storage/gatekeeper/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(GATEKEEPER_SCHEMA);

const changed = db
  .prepare(
    `UPDATE requests SET risk_score=?, risk_band=?, risk_findings=?, recommended_hours=?, ai_summary=?
     WHERE id=? AND status='pending'`,
  )
  .run(verdict.risk_score, verdict.risk_band, JSON.stringify(verdict.findings), verdict.recommended_hours, verdict.summary, request_id);

if (changed.changes === 0) {
  console.error(`Request ${request_id} was decided before scoring completed; score discarded.`);
  process.exit(0);
}

db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)").run(
  new Date().toISOString(),
  "gatekeeper.ai",
  "request.scored",
  "request",
  request_id,
  `${verdict.risk_band} (${verdict.risk_score}) — ${verdict.recommendation}`,
);

console.log(JSON.stringify({ request_id, risk_band: verdict.risk_band, risk_score: verdict.risk_score }));
