import { Database } from "bun:sqlite";
import { BEACON_SCHEMA } from "./schema";

const FAILURES_TO_OPEN = 3;
const raw = await Bun.stdin.text();
if (!raw.trim()) process.exit(0);

const { checked_at, results } = JSON.parse(raw) as {
  checked_at: string;
  results: Array<{ component_id: string; name: string; ok: boolean; latency_ms: number; detail: string | null }>;
};

const db = new Database("/storage/beacon/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(BEACON_SCHEMA);

const insertCheck = db.prepare("INSERT INTO checks (component_id,at,ok,latency_ms,detail) VALUES (?,?,?,?,?)");
const audit = db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)");
const opened: string[] = [];
const recovered: string[] = [];

for (const result of results) {
  insertCheck.run(result.component_id, checked_at, result.ok ? 1 : 0, result.ok ? result.latency_ms : null, result.detail);
}

for (const result of results) {
  const recent = db
    .query("SELECT ok FROM checks WHERE component_id = ? ORDER BY at DESC LIMIT ?")
    .all(result.component_id, FAILURES_TO_OPEN) as any[];
  const consecutiveFailures = recent.length === FAILURES_TO_OPEN && recent.every((c) => !c.ok);

  const openIncident = db
    .query("SELECT id, components FROM incidents WHERE status != 'resolved'")
    .all()
    .find((i: any) => JSON.parse(i.components).includes(result.component_id)) as any;

  if (consecutiveFailures && !openIncident) {
    const id = `inc_${Date.now().toString(36)}`;
    const title = `${result.name} unavailable`;
    db.prepare("INSERT INTO incidents (id,title,status,impact,components,started_at,created_by) VALUES (?,?,'investigating','major',?,?, 'beacon.monitor')")
      .run(id, title, JSON.stringify([result.component_id]), checked_at);
    db.prepare("INSERT INTO incident_updates (incident_id,at,status,body,author) VALUES (?,?,'investigating',?, 'beacon.monitor')").run(
      id,
      checked_at,
      `We are investigating errors affecting ${result.name}. Automated checks have failed ${FAILURES_TO_OPEN} times in a row. The next update will follow within 30 minutes.`,
    );
    db.prepare("UPDATE components SET status='major' WHERE id=?").run(result.component_id);
    audit.run(checked_at, "beacon.monitor", "incident.declared", "incident", id, `${title} — ${result.detail ?? "no response"}`);
    opened.push(id);
  }

  if (result.ok && openIncident) {
    const component = db.query("SELECT status FROM components WHERE id=?").get(result.component_id) as any;
    if (component?.status !== "operational") {
      db.prepare("UPDATE components SET status='degraded' WHERE id=?").run(result.component_id);
      audit.run(checked_at, "beacon.monitor", "component.recovering", "component", result.component_id, "Checks passing again; incident still open for operator sign-off");
      recovered.push(result.component_id);
    }
  }
}

console.log(
  JSON.stringify({
    checked_at,
    recorded: results.length,
    failing: results.filter((r) => !r.ok).map((r) => ({ component: r.name, detail: r.detail })),
    incidents_opened: opened,
    components_recovering: recovered,
  }),
);
