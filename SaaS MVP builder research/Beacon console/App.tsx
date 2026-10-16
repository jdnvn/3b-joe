import { useEffect, useState } from "react";
import { getJSON, postJSON, url } from "./api";

type Component = { id: string; name: string; status: string; monitored: boolean; uptime_90d: number | null; latency_avg: number | null };
type Update = { id: number; at: string; status: string; body: string; author: string };
type Incident = { id: string; title: string; status: string; impact: string; components: string[]; component_names: string[]; started_at: string; resolved_at: string | null; created_by: string; updates: Update[] };
type Audit = { id: number; at: string; actor: string; action: string; entity_id: string; detail: string | null };
type Payload = {
  initialised: boolean; viewer: string;
  stats: { overall: string; active_incidents: number; mttr_minutes: number | null; uptime_90d: number | null; monitored_components: number } | null;
  components: Component[]; incidents: Incident[]; audit: Audit[];
};

const COMPONENT_STATUSES = ["operational", "degraded", "partial", "major", "maintenance"] as const;
const INCIDENT_STATUSES = ["investigating", "identified", "monitoring", "resolved"] as const;
const IMPACTS = ["none", "minor", "major", "critical"] as const;

const DOT: Record<string, string> = {
  operational: "bg-lime-signal", degraded: "bg-amber-300", partial: "bg-orange-400", major: "bg-rose-500", maintenance: "bg-sky-400",
};

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

const field = "mt-1.5 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 text-sm outline-none placeholder:text-bone/25 focus:border-lime-signal";
const label = "block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40";
const primary = "rounded-sm bg-lime-signal px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink transition hover:brightness-110 disabled:opacity-30";
const ghost = "rounded-sm border border-white/20 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-bone/70 transition hover:border-lime-signal/60 hover:text-lime-signal disabled:opacity-30";

function Drafter({
  context, onUse,
}: {
  context: Record<string, unknown>;
  onUse: (text: string, status: string) => void;
}) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ body: string; suggested_status: string; withheld: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setDraft(await postJSON<{ body: string; suggested_status: string; withheld: string[] }>("/beacon/draft", { ...context, notes }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-sm border border-white/10 bg-ink-3/50 p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-lime-signal/80">Draft from rough notes</div>
      <textarea
        value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
        placeholder="cert rollover on idp-2 broke token validation, rolling back now, ~20 min"
        className={field}
      />
      <div className="mt-2 flex items-center gap-3">
        <button onClick={run} disabled={busy || notes.trim().length < 10} className={ghost}>{busy ? "Writing…" : "Write customer update"}</button>
        {error ? <span className="font-mono text-xs text-rose-300">{error}</span> : null}
      </div>
      {draft ? (
        <div className="mt-3 rounded-sm border border-lime-signal/25 bg-lime-signal/[0.04] p-3.5">
          <p className="text-sm leading-relaxed text-bone/90">{draft.body}</p>
          {draft.withheld.length ? (
            <div className="mt-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Held back from the public text</div>
              <ul className="mt-1 space-y-0.5">
                {draft.withheld.map((w, i) => <li key={i} className="text-xs text-bone/55">· {w}</li>)}
              </ul>
            </div>
          ) : null}
          <button onClick={() => onUse(draft.body, draft.suggested_status)} className={`${primary} mt-3`}>
            Use this · status {draft.suggested_status}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Declare({ components, onDone }: { components: Component[]; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState<string>("minor");
  const [selected, setSelected] = useState<string[]>([]);
  const [update, setUpdate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await postJSON("/beacon/update", { action: "declare", title, impact, components: selected, update });
      setTitle("");
      setUpdate("");
      setSelected([]);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-3xl">
      <h2 className="font-display text-3xl">Declare an incident</h2>
      <p className="mt-2 text-sm text-bone/55">Publishing here updates the public status page immediately and sets the affected components.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className={label}>Customer-facing title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Elevated SSO login failures" className={field} />
        </label>
        <label><span className={label}>Impact</span>
          <select value={impact} onChange={(e) => setImpact(e.target.value)} className={field}>
            {IMPACTS.map((i) => <option key={i} value={i}>{i}</option>)}
          </select>
        </label>
        <div>
          <span className={label}>Affected components</span>
          <div className="mt-2 space-y-1">
            {components.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm text-bone/75">
                <input
                  type="checkbox" checked={selected.includes(c.id)}
                  onChange={(e) => setSelected(e.target.checked ? [...selected, c.id] : selected.filter((id) => id !== c.id))}
                  className="accent-lime-signal"
                />
                {c.name}
              </label>
            ))}
          </div>
        </div>
      </div>
      <label className="mt-5 block"><span className={label}>First update</span>
        <textarea value={update} onChange={(e) => setUpdate(e.target.value)} rows={3} placeholder="We are investigating…" className={field} />
      </label>
      <div className="mt-4"><Drafter context={{ title, status: "investigating", components: selected }} onUse={(text) => setUpdate(text)} /></div>
      <div className="mt-5 flex items-center gap-3">
        <button onClick={submit} disabled={busy || title.length < 5 || !selected.length || update.trim().length < 20} className={primary}>
          {busy ? "Publishing…" : "Publish incident"}
        </button>
        {error ? <span className="font-mono text-xs text-rose-300">{error}</span> : null}
      </div>
    </section>
  );
}

function IncidentPanel({ incident, onChanged }: { incident: Incident; onChanged: () => void }) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState(incident.status === "resolved" ? "resolved" : incident.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const post = async () => {
    setBusy(true);
    setError(null);
    try {
      await postJSON("/beacon/update", { action: "update", incident_id: incident.id, status, update: text });
      setText("");
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="rise rounded-sm border border-white/12 bg-ink-2/60 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="font-display text-2xl">{incident.title}</h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-200">{incident.status} · {incident.impact}</span>
      </div>
      <div className="mt-1 font-mono text-[11px] text-bone/45">
        Started {when(incident.started_at)} by {incident.created_by} · {incident.component_names.join(", ")}
      </div>
      <ol className="mt-4 space-y-3 border-l border-white/15 pl-5">
        {incident.updates.map((u) => (
          <li key={u.id} className="relative">
            <span className="absolute -left-[26px] top-1.5 h-2 w-2 rounded-full bg-lime-signal/70" />
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">{u.status} · {when(u.at)} · {u.author}</div>
            <p className="mt-1 text-sm text-bone/85">{u.body}</p>
          </li>
        ))}
      </ol>

      {incident.status !== "resolved" ? (
        <div className="mt-5 border-t border-white/10 pt-5">
          <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <label><span className={label}>New status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={field}>
                {INCIDENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label><span className={label}>Update text</span>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className={field} placeholder="What customers should know now" />
            </label>
          </div>
          <div className="mt-3">
            <Drafter
              context={{ title: incident.title, status: incident.status, components: incident.component_names, previous_updates: incident.updates.map((u) => u.body) }}
              onUse={(body, suggested) => {
                setText(body);
                setStatus(suggested);
              }}
            />
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button onClick={post} disabled={busy || text.trim().length < 20} className={primary}>
              {status === "resolved" ? "Publish & resolve" : "Publish update"}
            </button>
            {error ? <span className="font-mono text-xs text-rose-300">{error}</span> : null}
          </div>
        </div>
      ) : (
        <p className="mt-4 font-mono text-[11px] text-bone/40">Resolved {incident.resolved_at ? when(incident.resolved_at) : ""}</p>
      )}
    </article>
  );
}

export default function App() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"live" | "declare" | "history">("live");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setData(await getJSON<Payload>("/beacon/data"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    let live = true;
    let timer: number | undefined;
    const loop = async () => {
      await load();
      if (live) timer = window.setTimeout(loop, 20000);
    };
    loop();
    return () => {
      live = false;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const setComponent = async (id: string, status: string) => {
    setBusy(true);
    try {
      await postJSON("/beacon/update", { action: "set_component", component_id: id, status });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const active = (data?.incidents ?? []).filter((i) => i.status !== "resolved");
  const past = (data?.incidents ?? []).filter((i) => i.status === "resolved");

  return (
    <div className="grain min-h-screen">
      <title>Beacon console — incident operations</title>
      <div className="mx-auto max-w-6xl px-6 py-10 lg:px-10">
        <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-6">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.3em] text-lime-signal/70">Beacon console</div>
            <h1 className="mt-1 font-display text-5xl leading-none tracking-tight">Incident operations</h1>
            <p className="mt-3 max-w-2xl text-sm text-bone/55">
              Declare incidents, post updates customers can actually read, and drive the public page. Replaces the status-page and incident-comms seats you rent per engineer.
            </p>
          </div>
          <div className="text-right">
            <a href={url("/status")} className="font-mono text-[11px] uppercase tracking-[0.14em] text-lime-signal hover:underline">View public page →</a>
            <div className="mt-2 font-mono text-[10px] text-bone/35">{data?.viewer}</div>
          </div>
        </header>

        {data?.stats ? (
          <section className="mt-7 grid grid-cols-2 gap-6 md:grid-cols-5">
            {[
              ["Overall", data.stats.overall],
              ["Active incidents", String(data.stats.active_incidents)],
              ["90-day uptime", data.stats.uptime_90d === null ? "—" : `${data.stats.uptime_90d}%`],
              ["MTTR", data.stats.mttr_minutes === null ? "—" : `${Math.round(data.stats.mttr_minutes / 60)}h`],
              ["Monitored", `${data.stats.monitored_components}/${data.components.length}`],
            ].map(([l, v]) => (
              <div key={l} className="border-l border-white/10 pl-4">
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-bone/40">{l}</div>
                <div className="mt-1 font-display text-3xl leading-none text-lime-signal">{v}</div>
              </div>
            ))}
          </section>
        ) : null}

        <nav className="mt-9 flex gap-1 border-b border-white/10">
          {([["live", `Live${active.length ? ` (${active.length})` : ""}`], ["declare", "Declare"], ["history", "History & audit"]] as const).map(([id, text]) => (
            <button
              key={id} onClick={() => setTab(id)}
              className={`-mb-px border-b-2 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] transition ${tab === id ? "border-lime-signal text-bone" : "border-transparent text-bone/40 hover:text-bone/70"}`}
            >
              {text}
            </button>
          ))}
        </nav>

        {error ? <p className="mt-6 rounded-sm border border-rose-500/40 bg-rose-500/10 p-3 font-mono text-xs text-rose-200">{error}</p> : null}

        <main className="mt-8 pb-20">
          {tab === "live" ? (
            <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
              <div className="space-y-5">
                {active.length ? (
                  active.map((incident) => <IncidentPanel key={incident.id} incident={incident} onChanged={load} />)
                ) : (
                  <p className="py-16 text-center font-display text-2xl text-bone/30">No open incidents. The page is green.</p>
                )}
              </div>
              <aside>
                <h2 className="font-mono text-[10px] uppercase tracking-[0.18em] text-bone/40">Components</h2>
                <div className="mt-3 space-y-2">
                  {(data?.components ?? []).map((c) => (
                    <div key={c.id} className="rounded-sm border border-white/10 bg-ink-2/50 p-3">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${DOT[c.status] ?? DOT.operational}`} />
                        <span className="text-sm">{c.name}</span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-bone/35">
                        {c.uptime_90d === null ? "not measured" : `${c.uptime_90d}% / 90d`}{c.latency_avg ? ` · ${c.latency_avg}ms` : ""}{c.monitored ? " · auto-checked" : " · manual"}
                      </div>
                      <select
                        value={c.status} disabled={busy} onChange={(e) => setComponent(c.id, e.target.value)}
                        className="mt-2 w-full rounded-sm border border-white/10 bg-ink px-2 py-1 font-mono text-[11px] outline-none focus:border-lime-signal"
                      >
                        {COMPONENT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </aside>
            </div>
          ) : null}

          {tab === "declare" ? <Declare components={data?.components ?? []} onDone={() => { setTab("live"); load(); }} /> : null}

          {tab === "history" ? (
            <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="space-y-5">
                {past.map((incident) => <IncidentPanel key={incident.id} incident={incident} onChanged={load} />)}
              </div>
              <div>
                <h2 className="font-display text-2xl">Audit trail</h2>
                <ul className="mt-3">
                  {(data?.audit ?? []).map((a) => (
                    <li key={a.id} className="border-b border-white/5 py-2.5">
                      <div className="font-mono text-[11px] text-lime-signal/80">{a.action}<span className="ml-2 text-bone/35">{when(a.at)}</span></div>
                      <div className="text-xs text-bone/65">{a.detail}</div>
                      <div className="font-mono text-[10px] text-bone/30">{a.actor} · {a.entity_id}</div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
