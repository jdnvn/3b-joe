import { useEffect, useState } from "react";
import { getJSON } from "./api";

type Day = { day: string; uptime: number | null; latency: number | null };
type Component = {
  id: string; name: string; description: string | null; status: string; monitored: boolean;
  history: Day[]; uptime_90d: number | null; latency_avg: number | null;
};
type Update = { id: number; at: string; status: string; body: string; author: string };
type Incident = {
  id: string; title: string; status: string; impact: string; component_names: string[];
  started_at: string; resolved_at: string | null; updates: Update[];
};
type Stats = { overall: string; active_incidents: number; incidents_90d: number; mttr_minutes: number | null; uptime_90d: number | null };
type Payload = { initialised: boolean; stats: Stats | null; components: Component[]; incidents: Incident[] };

const STATUS: Record<string, { label: string; dot: string; text: string }> = {
  operational: { label: "Operational", dot: "bg-lime-signal", text: "text-lime-signal" },
  degraded: { label: "Degraded performance", dot: "bg-amber-300", text: "text-amber-200" },
  partial: { label: "Partial outage", dot: "bg-orange-400", text: "text-orange-300" },
  major: { label: "Major outage", dot: "bg-rose-500", text: "text-rose-300" },
  maintenance: { label: "Under maintenance", dot: "bg-sky-400", text: "text-sky-300" },
};

const HEADLINE: Record<string, string> = {
  operational: "All systems operational",
  degraded: "Some systems are degraded",
  partial: "Partial service outage",
  major: "Major service outage",
  maintenance: "Planned maintenance in progress",
};

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

function Timeline({ history }: { history: Day[] }) {
  return (
    <div className="flex h-8 items-stretch gap-[2px]">
      {history.map((d) => {
        const tone =
          d.uptime === null ? "bg-white/10" : d.uptime >= 99.9 ? "bg-lime-signal/80" : d.uptime >= 95 ? "bg-amber-300/80" : d.uptime >= 50 ? "bg-orange-400/80" : "bg-rose-500/80";
        return (
          <div
            key={d.day}
            title={`${d.day} — ${d.uptime === null ? "no data" : `${d.uptime}% uptime`}${d.latency ? `, ${d.latency}ms avg` : ""}`}
            className={`flex-1 rounded-[1px] transition hover:brightness-150 ${tone}`}
          />
        );
      })}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    const loop = async () => {
      try {
        const payload = await getJSON<Payload>("/beacon/data");
        if (live) {
          setData(payload);
          setError(null);
        }
      } catch (e) {
        if (live) setError((e as Error).message);
      }
      if (live) timer = window.setTimeout(loop, 30000);
    };
    loop();
    return () => {
      live = false;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const overall = data?.stats?.overall ?? "operational";
  const tone = STATUS[overall] ?? STATUS.operational;
  const active = (data?.incidents ?? []).filter((i) => i.status !== "resolved");
  const past = (data?.incidents ?? []).filter((i) => i.status === "resolved");

  return (
    <div className="grain min-h-screen">
      <title>Service status — Beacon</title>
      <div
        className="border-b border-white/10"
        style={{ backgroundImage: "radial-gradient(120% 140% at 15% 0%, rgba(168,224,90,0.10), transparent 60%)" }}
      >
        <div className="mx-auto max-w-4xl px-6 py-14">
          <div className="font-mono text-[11px] uppercase tracking-[0.3em] text-lime-signal/70">Beacon · service status</div>
          <div className="mt-5 flex items-center gap-4">
            <span className={`relative flex h-3.5 w-3.5 shrink-0`}>
              <span className={`absolute inline-flex h-full w-full animate-ping rounded-full ${tone.dot} opacity-60`} />
              <span className={`relative inline-flex h-3.5 w-3.5 rounded-full ${tone.dot}`} />
            </span>
            <h1 className="font-display text-5xl leading-none tracking-tight sm:text-6xl">{HEADLINE[overall] ?? "Service status"}</h1>
          </div>
          <p className="mt-4 max-w-xl text-sm text-bone/55">
            Live component health, incident history, and 90 days of uptime. Updated every 30 seconds from the checks that run against each component.
          </p>
          {data?.stats ? (
            <dl className="mt-8 flex flex-wrap gap-x-12 gap-y-4">
              {[
                ["90-day uptime", data.stats.uptime_90d === null ? "—" : `${data.stats.uptime_90d}%`],
                ["Incidents (90d)", String(data.stats.incidents_90d)],
                ["Mean time to resolve", data.stats.mttr_minutes === null ? "—" : `${Math.round(data.stats.mttr_minutes / 60)}h ${data.stats.mttr_minutes % 60}m`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-bone/40">{label}</dt>
                  <dd className="mt-1 font-display text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>

      <main className="mx-auto max-w-4xl px-6 py-12">
        {error ? <p className="rounded-sm border border-rose-500/40 bg-rose-500/10 p-3 font-mono text-xs text-rose-200">{error}</p> : null}

        {active.length ? (
          <section className="mb-14">
            <h2 className="font-display text-3xl">Active incidents</h2>
            <div className="mt-5 space-y-6">
              {active.map((incident) => (
                <article key={incident.id} className="rise rounded-sm border border-amber-300/30 bg-amber-300/[0.04] p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="font-display text-2xl">{incident.title}</h3>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200">{incident.status} · {incident.impact} impact</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-bone/45">
                    Started {when(incident.started_at)} · {incident.component_names.join(", ")}
                  </div>
                  <ol className="mt-5 space-y-4 border-l border-white/15 pl-5">
                    {incident.updates.map((update) => (
                      <li key={update.id} className="relative">
                        <span className="absolute -left-[26px] top-1.5 h-2 w-2 rounded-full bg-amber-300" />
                        <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">{update.status} · {when(update.at)}</div>
                        <p className="mt-1 text-sm leading-relaxed text-bone/85">{update.body}</p>
                      </li>
                    ))}
                  </ol>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <section>
          <h2 className="font-display text-3xl">Components</h2>
          <div className="mt-5 divide-y divide-white/8 border-y border-white/10">
            {(data?.components ?? []).map((component) => {
              const componentTone = STATUS[component.status] ?? STATUS.operational;
              return (
                <div key={component.id} className="py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <h3 className="text-lg">{component.name}</h3>
                      {component.description ? <p className="mt-0.5 text-xs text-bone/45">{component.description}</p> : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${componentTone.dot}`} />
                      <span className={`font-mono text-[11px] uppercase tracking-[0.14em] ${componentTone.text}`}>{componentTone.label}</span>
                    </div>
                  </div>
                  <div className="mt-4"><Timeline history={component.history} /></div>
                  <div className="mt-2 flex justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-bone/35">
                    <span>90 days ago</span>
                    <span>
                      {component.uptime_90d === null ? "not measured" : `${component.uptime_90d}% uptime`}
                      {component.latency_avg ? ` · ${component.latency_avg}ms avg` : ""}
                      {component.monitored ? "" : " · reported manually"}
                    </span>
                    <span>today</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {past.length ? (
          <section className="mt-14">
            <h2 className="font-display text-3xl">Incident history</h2>
            <div className="mt-5 space-y-8">
              {past.map((incident) => (
                <article key={incident.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="font-display text-xl">{incident.title}</h3>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">
                      {when(incident.started_at)} → {incident.resolved_at ? when(incident.resolved_at) : "—"}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-bone/40">{incident.impact} impact · {incident.component_names.join(", ")}</div>
                  <p className="mt-3 text-sm leading-relaxed text-bone/70">{incident.updates[0]?.body}</p>
                  <details className="mt-2">
                    <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.14em] text-bone/40 hover:text-lime-signal">Full timeline ({incident.updates.length})</summary>
                    <ol className="mt-3 space-y-3 border-l border-white/10 pl-5">
                      {[...incident.updates].reverse().map((update) => (
                        <li key={update.id}>
                          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/35">{update.status} · {when(update.at)}</div>
                          <p className="mt-1 text-sm text-bone/70">{update.body}</p>
                        </li>
                      ))}
                    </ol>
                  </details>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <footer className="mt-16 border-t border-white/10 pt-6 font-mono text-[11px] text-bone/35">
          Beacon runs as a 3B workflow. Checks, incident records, and this page are the same three steps — no status-page subscription involved.
        </footer>
      </main>
    </div>
  );
}
