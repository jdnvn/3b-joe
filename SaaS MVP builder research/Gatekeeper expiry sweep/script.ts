import { Database } from "bun:sqlite";
import { GATEKEEPER_SCHEMA } from "./schema";

const db = new Database("/storage/gatekeeper/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(GATEKEEPER_SCHEMA);

const now = new Date();
const nowIso = now.toISOString();
const audit = db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)");

const due = db
  .query(
    `SELECT r.id, r.requester, r.level, r.expires_at, s.name AS system_name, s.owner
     FROM requests r LEFT JOIN systems s ON s.id = r.system_id
     WHERE r.status='approved' AND r.expires_at IS NOT NULL AND r.expires_at <= ?`,
  )
  .all(nowIso) as any[];

for (const grant of due) {
  db.prepare("UPDATE requests SET status='expired' WHERE id=?").run(grant.id);
  audit.run(nowIso, "gatekeeper.sweep", "grant.expired", "request", grant.id, `${grant.level} on ${grant.system_name} revoked at window end`);
}

const staleCutoff = new Date(now.getTime() - 8 * 3600_000).toISOString();
const stale = db
  .query(
    `SELECT r.id, r.requester, r.level, r.risk_band, r.created_at, s.name AS system_name, s.owner
     FROM requests r LEFT JOIN systems s ON s.id = r.system_id
     WHERE r.status='pending' AND r.created_at <= ?`,
  )
  .all(staleCutoff) as any[];

for (const request of stale) {
  audit.run(nowIso, "gatekeeper.sweep", "request.nudged", "request", request.id, `Pending ${Math.round((now.getTime() - Date.parse(request.created_at)) / 3600_000)}h — approver reminded`);
}

const expiringSoon = db
  .query(
    `SELECT r.id, r.requester, r.level, r.expires_at, s.name AS system_name
     FROM requests r LEFT JOIN systems s ON s.id = r.system_id
     WHERE r.status='approved' AND r.expires_at > ? AND r.expires_at <= ?`,
  )
  .all(nowIso, new Date(now.getTime() + 3600_000).toISOString()) as any[];

console.log(
  JSON.stringify({
    swept_at: nowIso,
    revocation_tasks: due.map((g) => ({ request_id: g.id, user: g.requester, system: g.system_name, level: g.level, notify: g.owner })),
    approver_reminders: stale.map((r) => ({ request_id: r.id, requester: r.requester, system: r.system_name, risk_band: r.risk_band, notify: r.owner })),
    expiring_within_the_hour: expiringSoon.map((r) => ({ request_id: r.id, user: r.requester, system: r.system_name, expires_at: r.expires_at })),
  }),
);
