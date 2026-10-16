import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { readRequest, respond } from "./http";

const DB_PATH = "/storage/gatekeeper/db.sqlite";
const req = await readRequest();

if (!existsSync(DB_PATH)) {
  respond(200, { initialised: false, systems: [], requests: [], audit: [], stats: null });
  process.exit(0);
}

const db = new Database(DB_PATH, { readonly: true });
const q = <T = any,>(sql: string, ...args: any[]) => db.query(sql).all(...args) as T[];

const systems = q("SELECT * FROM systems ORDER BY name").map((s: any) => ({ ...s, levels: JSON.parse(s.levels) }));

const requests = q(`
  SELECT r.*, s.name AS system_name, s.criticality, s.category, s.owner AS system_owner, s.max_hours
  FROM requests r LEFT JOIN systems s ON s.id = r.system_id
  ORDER BY r.created_at DESC
`).map((r: any) => ({
  ...r,
  risk_findings: r.risk_findings ? JSON.parse(r.risk_findings) : [],
}));

const audit = q("SELECT * FROM audit ORDER BY id DESC LIMIT 200");

const now = Date.now();
const active = requests.filter((r) => r.status === "approved" && r.expires_at && Date.parse(r.expires_at) > now);
const decided = requests.filter((r) => r.decided_at);
const medianMinutes = (() => {
  const times = decided
    .map((r) => (Date.parse(r.decided_at) - Date.parse(r.created_at)) / 60000)
    .sort((a, b) => a - b);
  if (!times.length) return null;
  return Math.round(times[Math.floor(times.length / 2)]);
})();

const stats = {
  pending: requests.filter((r) => r.status === "pending").length,
  active_grants: active.length,
  expiring_soon: active.filter((r) => Date.parse(r.expires_at) - now < 4 * 3600_000).length,
  denied_30d: requests.filter((r) => r.status === "denied" && now - Date.parse(r.created_at) < 30 * 86400_000).length,
  high_risk_pending: requests.filter((r) => r.status === "pending" && (r.risk_band === "high" || r.risk_band === "critical")).length,
  median_decision_minutes: medianMinutes,
  standing_access_eliminated: requests.filter((r) => r.status === "expired" || r.status === "revoked").length,
};

if (req.query.get("format") === "csv") {
  const rows = [
    ["request_id", "requester", "system", "level", "status", "risk_band", "risk_score", "granted_at", "expires_at", "approver", "justification"].join(","),
    ...requests.map((r) =>
      [r.id, r.requester, r.system_name ?? r.system_id, r.level, r.status, r.risk_band ?? "", r.risk_score ?? "", r.decided_at ?? "", r.expires_at ?? "", r.decided_by ?? "", r.justification]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    ),
  ].join("\n");
  respond(200, rows, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="access-review-${new Date().toISOString().slice(0, 10)}.csv"`,
  });
  process.exit(0);
}

respond(200, { initialised: true, generated_at: new Date().toISOString(), viewer: req.actor, stats, systems, requests, audit });
