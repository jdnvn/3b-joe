import { Database } from "bun:sqlite";
import { readRequest, respond, fail } from "./http";
import { BEACON_SCHEMA } from "./schema";

const req = await readRequest();
if (req.method !== "POST") fail(405, "Use POST");

const body = (() => {
  try {
    return req.json<Record<string, any>>();
  } catch {
    return fail(400, "Body must be JSON");
  }
})();

const db = new Database("/storage/beacon/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(BEACON_SCHEMA);

const now = new Date().toISOString();
const audit = db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)");
const IMPACT_STATUS: Record<string, string> = { none: "operational", minor: "degraded", major: "partial", critical: "major" };
const action = String(body.action ?? "");

if (action === "declare") {
  const title = String(body.title ?? "").trim();
  const impact = String(body.impact ?? "minor");
  const componentIds: string[] = Array.isArray(body.components) ? body.components.map(String) : [];
  const update = String(body.update ?? "").trim();

  if (title.length < 5) fail(400, "Give the incident a title customers can understand");
  if (!componentIds.length) fail(400, "Select at least one affected component");
  if (!["none", "minor", "major", "critical"].includes(impact)) fail(400, "Unknown impact");
  if (update.length < 20) fail(400, "The first update must say something useful (20 characters or more)");

  const known = db.query("SELECT id FROM components").all() as any[];
  const unknown = componentIds.filter((id) => !known.some((k) => k.id === id));
  if (unknown.length) fail(400, `Unknown component: ${unknown.join(", ")}`);

  const id = `inc_${Date.now().toString(36)}`;
  db.prepare("INSERT INTO incidents (id,title,status,impact,components,started_at,created_by) VALUES (?,?,'investigating',?,?,?,?)")
    .run(id, title, impact, JSON.stringify(componentIds), now, req.actor);
  db.prepare("INSERT INTO incident_updates (incident_id,at,status,body,author) VALUES (?,?,'investigating',?,?)").run(id, now, update, req.actor);
  for (const componentId of componentIds) {
    db.prepare("UPDATE components SET status=? WHERE id=?").run(IMPACT_STATUS[impact], componentId);
  }
  audit.run(now, req.actor, "incident.declared", "incident", id, `${impact} — ${title}`);
  respond(201, { ok: true, incident: { id, status: "investigating" } });
  process.exit(0);
}

if (action === "update") {
  const id = String(body.incident_id ?? "");
  const status = String(body.status ?? "");
  const text = String(body.update ?? "").trim();
  const incident = db.query("SELECT * FROM incidents WHERE id = ?").get(id) as any;

  if (!incident) fail(404, "Unknown incident");
  if (incident.status === "resolved") fail(409, "This incident is already resolved");
  if (!["investigating", "identified", "monitoring", "resolved"].includes(status)) fail(400, "Unknown status");
  if (text.length < 20) fail(400, "Updates must be at least 20 characters — customers read these");

  db.prepare("INSERT INTO incident_updates (incident_id,at,status,body,author) VALUES (?,?,?,?,?)").run(id, now, status, text, req.actor);
  if (status === "resolved") {
    db.prepare("UPDATE incidents SET status='resolved', resolved_at=? WHERE id=?").run(now, id);
    for (const componentId of JSON.parse(incident.components)) {
      db.prepare("UPDATE components SET status='operational' WHERE id=?").run(componentId);
    }
  } else {
    db.prepare("UPDATE incidents SET status=? WHERE id=?").run(status, id);
  }
  audit.run(now, req.actor, `incident.${status}`, "incident", id, text.slice(0, 120));
  respond(200, { ok: true, incident: { id, status } });
  process.exit(0);
}

if (action === "set_component") {
  const id = String(body.component_id ?? "");
  const status = String(body.status ?? "");
  if (!["operational", "degraded", "partial", "major", "maintenance"].includes(status)) fail(400, "Unknown component status");
  const changed = db.prepare("UPDATE components SET status=? WHERE id=?").run(status, id);
  if (changed.changes === 0) fail(404, "Unknown component");
  audit.run(now, req.actor, "component.status_set", "component", id, status);
  respond(200, { ok: true, component: { id, status } });
  process.exit(0);
}

fail(400, "action must be declare, update, or set_component");
