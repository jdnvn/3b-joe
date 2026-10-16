import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { readRequest, respond } from "./http";

const DB_PATH = "/storage/beacon/db.sqlite";
const req = await readRequest();

if (!existsSync(DB_PATH)) {
  respond(200, { initialised: false, components: [], incidents: [], stats: null });
  process.exit(0);
}

const db = new Database(DB_PATH, { readonly: true });
const dayKey = (iso: string) => iso.slice(0, 10);
const since = new Date(Date.now() - 90 * 86400_000).toISOString();

const components = db.query("SELECT * FROM components ORDER BY position").all() as any[];
const checks = db.query("SELECT component_id, at, ok, latency_ms FROM checks WHERE at >= ? ORDER BY at").all(since) as any[];

const byComponent = new Map<string, any[]>();
for (const c of checks) {
  const list = byComponent.get(c.component_id) ?? [];
  list.push(c);
  byComponent.set(c.component_id, list);
}

const days: string[] = [];
for (let d = 89; d >= 0; d--) days.push(dayKey(new Date(Date.now() - d * 86400_000).toISOString()));

const componentView = components.map((c) => {
  const list = byComponent.get(c.id) ?? [];
  const buckets = new Map<string, { ok: number; total: number; latency: number[] }>();
  for (const check of list) {
    const key = dayKey(check.at);
    const bucket = buckets.get(key) ?? { ok: 0, total: 0, latency: [] };
    bucket.total += 1;
    if (check.ok) bucket.ok += 1;
    if (check.latency_ms) bucket.latency.push(check.latency_ms);
    buckets.set(key, bucket);
  }
  const history = days.map((day) => {
    const bucket = buckets.get(day);
    if (!bucket) return { day, uptime: null as number | null, latency: null as number | null };
    return {
      day,
      uptime: Math.round((bucket.ok / bucket.total) * 1000) / 10,
      latency: bucket.latency.length ? Math.round(bucket.latency.reduce((a, b) => a + b, 0) / bucket.latency.length) : null,
    };
  });
  const measured = history.filter((h) => h.uptime !== null);
  const latencies = history.map((h) => h.latency).filter((l): l is number => l !== null);
  return {
    ...c,
    history,
    uptime_90d: measured.length ? Math.round((measured.reduce((sum, h) => sum + (h.uptime ?? 0), 0) / measured.length) * 100) / 100 : null,
    latency_avg: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
    monitored: !!c.monitor_url,
  };
});

const updates = db.query("SELECT * FROM incident_updates ORDER BY at").all() as any[];
const incidents = (db.query("SELECT * FROM incidents ORDER BY started_at DESC").all() as any[]).map((i) => ({
  ...i,
  components: JSON.parse(i.components),
  component_names: JSON.parse(i.components).map((id: string) => components.find((c) => c.id === id)?.name ?? id),
  updates: updates.filter((u) => u.incident_id === i.id).reverse(),
}));

const active = incidents.filter((i) => i.status !== "resolved");
const resolvedThisQuarter = incidents.filter((i) => i.status === "resolved" && Date.parse(i.started_at) > Date.now() - 90 * 86400_000);
const mttr = resolvedThisQuarter
  .filter((i) => i.resolved_at)
  .map((i) => (Date.parse(i.resolved_at) - Date.parse(i.started_at)) / 60000);

const worstStatus = componentView.some((c) => c.status === "major")
  ? "major"
  : componentView.some((c) => c.status === "partial")
    ? "partial"
    : componentView.some((c) => c.status === "degraded")
      ? "degraded"
      : componentView.some((c) => c.status === "maintenance")
        ? "maintenance"
        : "operational";

const stats = {
  overall: active.length ? worstStatus === "operational" ? "degraded" : worstStatus : worstStatus,
  active_incidents: active.length,
  incidents_90d: resolvedThisQuarter.length + active.length,
  mttr_minutes: mttr.length ? Math.round(mttr.reduce((a, b) => a + b, 0) / mttr.length) : null,
  uptime_90d: (() => {
    const values = componentView.map((c) => c.uptime_90d).filter((v): v is number => v !== null);
    return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100 : null;
  })(),
  monitored_components: componentView.filter((c) => c.monitored).length,
};

respond(200, {
  initialised: true,
  generated_at: new Date().toISOString(),
  viewer: req.actor,
  stats,
  components: componentView,
  incidents,
  audit: db.query("SELECT * FROM audit ORDER BY id DESC LIMIT 100").all(),
});
