import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";

const DB_PATH = "/storage/beacon/db.sqlite";
if (!existsSync(DB_PATH)) {
  console.error("Beacon database not initialised yet; run the seed step first.");
  process.exit(0);
}

const db = new Database(DB_PATH, { readonly: true });
const components = db.query("SELECT id, name, monitor_url, status FROM components WHERE monitor_url IS NOT NULL ORDER BY position").all() as any[];

const results = await Promise.all(
  components.map(async (component) => {
    const started = Date.now();
    try {
      const res = await fetch(component.monitor_url, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
        headers: { "user-agent": "Beacon status monitor (3B workflow)" },
      });
      await res.arrayBuffer();
      const latency = Date.now() - started;
      return {
        component_id: component.id,
        name: component.name,
        ok: res.ok,
        latency_ms: latency,
        detail: res.ok ? null : `HTTP ${res.status} from ${new URL(component.monitor_url).host}`,
      };
    } catch (error) {
      return {
        component_id: component.id,
        name: component.name,
        ok: false,
        latency_ms: Date.now() - started,
        detail: `Request failed: ${(error as Error).message.slice(0, 120)}`,
      };
    }
  }),
);

console.log(JSON.stringify({ checked_at: new Date().toISOString(), results }));
