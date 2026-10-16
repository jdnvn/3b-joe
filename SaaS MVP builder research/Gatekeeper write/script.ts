import { Database } from "bun:sqlite";
import { readRequest, respond, fail } from "./http";
import { GATEKEEPER_SCHEMA } from "./schema";

const req = await readRequest();
if (req.method !== "POST") fail(405, "Use POST");

const body = (() => {
  try {
    return req.json<Record<string, any>>();
  } catch {
    return fail(400, "Body must be JSON");
  }
})();

const db = new Database("/storage/gatekeeper/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(GATEKEEPER_SCHEMA);

const now = new Date().toISOString();
const audit = (actor: string, action: string, id: string, detail: string) =>
  db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)").run(now, actor, action, "request", id, detail);

const action = String(body.action ?? "submit");

if (action === "submit") {
  const systemId = String(body.system_id ?? "");
  const level = String(body.level ?? "");
  const hours = Number(body.duration_hours ?? 0);
  const justification = String(body.justification ?? "").trim();
  const system = db.query("SELECT * FROM systems WHERE id = ?").get(systemId) as any;

  if (!system) fail(400, "Unknown system");
  if (!JSON.parse(system.levels).includes(level)) fail(400, "Unknown access level for this system");
  if (!Number.isFinite(hours) || hours < 1 || hours > 168) fail(400, "duration_hours must be between 1 and 168");
  if (justification.length < 15) fail(400, "Justification must be at least 15 characters");

  const id = `req_${Date.now().toString(36)}${Math.floor(Math.random() * 1e3).toString(36)}`;
  db.prepare(
    `INSERT INTO requests (id,requester,system_id,level,duration_hours,justification,ticket,status,created_at)
     VALUES (?,?,?,?,?,?,?, 'pending', ?)`,
  ).run(id, req.actor, systemId, level, Math.round(hours), justification, body.ticket ? String(body.ticket) : null, now);
  audit(req.actor, "request.created", id, `${level} on ${system.name} for ${Math.round(hours)}h`);

  respond(201, {
    ok: true,
    scoring: true,
    request: { id, status: "pending", system: system.name, level, duration_hours: Math.round(hours) },
    request_for_scoring: {
      id,
      requester: req.actor,
      level,
      duration_hours: Math.round(hours),
      justification,
      ticket: body.ticket ?? null,
      system: { name: system.name, category: system.category, criticality: system.criticality, max_hours: system.max_hours, levels: JSON.parse(system.levels) },
    },
  });
  process.exit(0);
}

if (action === "decide") {
  const id = String(body.request_id ?? "");
  const decision = String(body.decision ?? "");
  const request = db.query("SELECT * FROM requests WHERE id = ?").get(id) as any;
  if (!request) fail(404, "Unknown request");
  if (request.status !== "pending") fail(409, `Request is already ${request.status}`);
  if (decision !== "approve" && decision !== "deny") fail(400, "decision must be approve or deny");
  if (request.requester === req.actor) fail(409, "Requesters cannot approve their own access");

  const note = String(body.note ?? "").trim() || null;

  if (decision === "deny") {
    db.prepare("UPDATE requests SET status='denied', decided_at=?, decided_by=?, decision_note=? WHERE id=?").run(now, req.actor, note, id);
    audit(req.actor, "request.denied", id, note ?? "");
    respond(200, { ok: true, request: { id, status: "denied" } });
    process.exit(0);
  }

  const grantedHours = Math.min(
    Number(body.granted_hours ?? request.duration_hours) || request.duration_hours,
    168,
  );
  const expires = new Date(Date.now() + grantedHours * 3600_000).toISOString();
  db.prepare(
    "UPDATE requests SET status='approved', duration_hours=?, decided_at=?, decided_by=?, decision_note=?, expires_at=? WHERE id=?",
  ).run(grantedHours, now, req.actor, note, expires, id);
  audit(req.actor, "request.approved", id, `${grantedHours}h, expires ${expires}${note ? ` — ${note}` : ""}`);
  respond(200, { ok: true, request: { id, status: "approved", expires_at: expires, granted_hours: grantedHours } });
  process.exit(0);
}

if (action === "revoke") {
  const id = String(body.request_id ?? "");
  const request = db.query("SELECT * FROM requests WHERE id = ?").get(id) as any;
  if (!request) fail(404, "Unknown request");
  if (request.status !== "approved") fail(409, "Only an active grant can be revoked");
  db.prepare("UPDATE requests SET status='revoked', expires_at=? WHERE id=?").run(now, id);
  audit(req.actor, "grant.revoked", id, String(body.note ?? "Revoked early by approver"));
  respond(200, { ok: true, request: { id, status: "revoked" } });
  process.exit(0);
}

fail(400, "action must be submit, decide, or revoke");
