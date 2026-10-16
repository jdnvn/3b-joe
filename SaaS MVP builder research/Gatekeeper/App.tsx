import { useEffect, useMemo, useState } from "react";
import { getJSON, postJSON, url } from "./api";

type System = { id: string; name: string; category: string; criticality: string; owner: string; levels: string[]; max_hours: number };
type Request = {
  id: string; requester: string; system_id: string; system_name: string | null; criticality: string | null; category: string | null;
  system_owner: string | null; max_hours: number | null; level: string; duration_hours: number; justification: string; ticket: string | null;
  status: string; risk_score: number | null; risk_band: string | null; risk_findings: string[]; recommended_hours: number | null;
  ai_summary: string | null; created_at: string; decided_at: string | null; decided_by: string | null; decision_note: string | null; expires_at: string | null;
};
type Audit = { id: number; at: string; actor: string; action: string; entity_id: string; detail: string | null };
type Stats = {
  pending: number; active_grants: number; expiring_soon: number; denied_30d: number; high_risk_pending: number;
  median_decision_minutes: number | null; standing_access_eliminated: number;
};
type Payload = { initialised: boolean; viewer: string; generated_at: string; stats: Stats | null; systems: System[]; requests: Request[]; audit: Audit[] };

const BAND: Record<string, { fg: string; bg: string; border: string; label: string }> = {
  low: { fg: "text-emerald-300", bg: "bg-emerald-400/10", border: "border-emerald-400/30", label: "Low" },
  medium: { fg: "text-amber-200", bg: "bg-amber-300/10", border: "border-amber-300/30", label: "Medium" },
  high: { fg: "text-orange-300", bg: "bg-orange-400/10", border: "border-orange-400/30", label: "High" },
  critical: { fg: "text-rose-300", bg: "bg-rose-500/10", border: "border-rose-500/40", label: "Critical" },
};

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

function ago(iso: string) {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 60) return `${mins}m ago`;
  if (mins < 2880) return `${Math.round(mins / 60)}h ago`;
  return `${Math.round(mins / 1440)}d ago`;
}

function until(iso: string) {
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60000);
  if (mins <= 0) return "expired";
  if (mins < 60) return `${mins}m left`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m left`;
}

function Ring({ score, band }: { score: number; band: string }) {
  const tone = BAND[band] ?? BAND.medium;
  return (
    <div className="relative grid h-16 w-16 shrink-0 place-items-center">
      <svg viewBox="0 0 40 40" className="absolute h-16 w-16 -rotate-90">
        <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-white/10" />
        <circle
          cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
          className={tone.fg} strokeDasharray={`${(score / 100) * 106.8} 106.8`}
        />
      </svg>
      <span className={`font-mono text-sm font-semibold ${tone.fg}`}>{score}</span>
    </div>
  );
}

function Stat({ label, value, hint, accent }: { label: string; value: string | number; hint?: string; accent?: boolean }) {
  return (
    <div className="border-l border-white/10 pl-4">
      <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-bone/40">{label}</div>
      <div className={`mt-1 font-display text-3xl leading-none ${accent ? "text-amber-signal" : "text-bone"}`}>{value}</div>
      {hint ? <div className="mt-1 text-xs text-bone/45">{hint}</div> : null}
    </div>
  );
}

function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "good" | "bad" | "warn" }) {
  const tones = {
    neutral: "border-white/15 text-bone/60",
    good: "border-emerald-400/30 text-emerald-300",
    bad: "border-rose-500/40 text-rose-300",
    warn: "border-amber-300/40 text-amber-200",
  } as const;
  return <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] ${tones[tone]}`}>{children}</span>;
}

function ReviewCard({ request, viewer, onDecide, busy }: { request: Request; viewer: string; onDecide: (d: "approve" | "deny", hours: number, note: string) => void; busy: boolean }) {
  const tone = BAND[request.risk_band ?? "medium"] ?? BAND.medium;
  const [hours, setHours] = useState(request.recommended_hours && request.recommended_hours > 0 ? request.recommended_hours : request.duration_hours);
  const [note, setNote] = useState("");
  const selfApproval = request.requester === viewer;

  return (
    <article className={`rise rounded-sm border ${tone.border} bg-ink-2/70 p-5`}>
      <div className="flex items-start gap-4">
        {request.risk_score === null ? (
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full border border-white/10">
            <span className="animate-pulse font-mono text-[10px] text-bone/40">AI</span>
          </div>
        ) : (
          <Ring score={request.risk_score} band={request.risk_band ?? "medium"} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl leading-tight">
              {request.level} <span className="text-bone/40">on</span> {request.system_name}
            </h3>
            {request.risk_band ? <Pill tone={request.risk_band === "low" ? "good" : request.risk_band === "critical" ? "bad" : "warn"}>{tone.label} risk</Pill> : <Pill>scoring…</Pill>}
            {request.criticality === "critical" ? <Pill tone="bad">critical system</Pill> : null}
          </div>
          <div className="mt-1.5 font-mono text-[11px] text-bone/45">
            {request.requester} · {request.duration_hours}h requested · {ago(request.created_at)}
            {request.ticket ? ` · ${request.ticket}` : " · no ticket"}
          </div>
          <p className="mt-3 border-l-2 border-white/10 pl-3 text-sm text-bone/75 italic">“{request.justification}”</p>

          {request.ai_summary ? (
            <div className="mt-4 rounded-sm bg-ink-3/60 p-3.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-signal/80">Risk engine</div>
              <p className="mt-1.5 text-sm text-bone/85">{request.ai_summary}</p>
              <ul className="mt-2.5 space-y-1">
                {request.risk_findings.map((f, i) => (
                  <li key={i} className="flex gap-2 text-xs text-bone/60">
                    <span className={tone.fg}>▸</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              {request.recommended_hours !== null ? (
                <div className="mt-3 font-mono text-[11px] text-bone/50">
                  Recommended window: {request.recommended_hours === 0 ? "deny" : `${request.recommended_hours}h`}
                  {request.max_hours ? ` · system maximum ${request.max_hours}h` : ""}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Grant hours</span>
              <input
                type="number" min={1} max={168} value={hours}
                onChange={(e) => setHours(Math.max(1, Math.min(168, Number(e.target.value) || 1)))}
                className="mt-1 w-24 rounded-sm border border-white/15 bg-ink px-2.5 py-1.5 font-mono text-sm outline-none focus:border-amber-signal"
              />
            </label>
            <label className="block min-w-[14rem] flex-1">
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Decision note</span>
              <input
                value={note} onChange={(e) => setNote(e.target.value)} placeholder="Condition, scope, or reason"
                className="mt-1 w-full rounded-sm border border-white/15 bg-ink px-2.5 py-1.5 text-sm outline-none placeholder:text-bone/25 focus:border-amber-signal"
              />
            </label>
            <div className="flex gap-2">
              <button
                disabled={busy || selfApproval}
                onClick={() => onDecide("approve", hours, note)}
                className="rounded-sm bg-amber-signal px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink transition hover:brightness-110 disabled:opacity-30"
              >
                Approve {hours}h
              </button>
              <button
                disabled={busy || selfApproval}
                onClick={() => onDecide("deny", hours, note)}
                className="rounded-sm border border-rose-500/50 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-30"
              >
                Deny
              </button>
            </div>
          </div>
          {selfApproval ? <p className="mt-2 font-mono text-[11px] text-rose-300/80">You raised this request — separation of duties blocks self-approval.</p> : null}
        </div>
      </div>
    </article>
  );
}

function RequestForm({ systems, onSubmitted }: { systems: System[]; onSubmitted: () => void }) {
  const [systemId, setSystemId] = useState(systems[0]?.id ?? "");
  const system = systems.find((s) => s.id === systemId);
  const [level, setLevel] = useState(system?.levels[0] ?? "");
  const [hours, setHours] = useState(4);
  const [ticket, setTicket] = useState("");
  const [justification, setJustification] = useState("");
  const [state, setState] = useState<{ busy: boolean; error?: string; done?: string }>({ busy: false });

  useEffect(() => {
    setLevel(system?.levels[0] ?? "");
    setHours(Math.min(4, system?.max_hours ?? 4));
  }, [systemId]);

  const submit = async () => {
    setState({ busy: true });
    try {
      const res = await postJSON<{ request: { id: string } }>("/gatekeeper/submit", {
        action: "submit", system_id: systemId, level, duration_hours: hours, justification, ticket: ticket || null,
      });
      setState({ busy: false, done: res.request.id });
      setJustification("");
      setTicket("");
      onSubmitted();
    } catch (e) {
      setState({ busy: false, error: (e as Error).message });
    }
  };

  return (
    <div className="max-w-2xl">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">System</span>
          <select value={systemId} onChange={(e) => setSystemId(e.target.value)} className="mt-1.5 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 text-sm outline-none focus:border-amber-signal">
            {systems.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Access level</span>
          <select value={level} onChange={(e) => setLevel(e.target.value)} className="mt-1.5 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 text-sm outline-none focus:border-amber-signal">
            {(system?.levels ?? []).map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Hours needed</span>
          <input type="number" min={1} max={168} value={hours} onChange={(e) => setHours(Number(e.target.value) || 1)} className="mt-1.5 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 font-mono text-sm outline-none focus:border-amber-signal" />
          {system ? <span className="mt-1 block text-xs text-bone/40">Policy maximum for this system: {system.max_hours}h · owner {system.owner}</span> : null}
        </label>
        <label className="block">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Change or incident ticket</span>
          <input value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="CHG-1234" className="mt-1.5 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 font-mono text-sm outline-none placeholder:text-bone/25 focus:border-amber-signal" />
        </label>
      </div>
      <label className="mt-5 block">
        <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">What are you doing, and why does it need this level?</span>
        <textarea
          value={justification} onChange={(e) => setJustification(e.target.value)} rows={4}
          placeholder="Rotating the KMS key used by the payments service after the vendor advisory; change window is tonight."
          className="mt-1.5 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 text-sm outline-none placeholder:text-bone/25 focus:border-amber-signal"
        />
        <span className="mt-1 block text-xs text-bone/40">{justification.trim().length}/15 characters minimum. The risk engine reads this, so specifics shorten your wait.</span>
      </label>
      <div className="mt-5 flex items-center gap-4">
        <button
          onClick={submit}
          disabled={state.busy || justification.trim().length < 15}
          className="rounded-sm bg-amber-signal px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink transition hover:brightness-110 disabled:opacity-30"
        >
          {state.busy ? "Submitting…" : "Request access"}
        </button>
        {state.done ? <span className="font-mono text-xs text-emerald-300">{state.done} submitted — scoring now, approver notified.</span> : null}
        {state.error ? <span className="font-mono text-xs text-rose-300">{state.error}</span> : null}
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"queue" | "active" | "request" | "audit">("queue");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setData(await getJSON<Payload>("/gatekeeper/data"));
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
      if (live) timer = window.setTimeout(loop, 15000);
    };
    loop();
    return () => {
      live = false;
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const pending = useMemo(() => (data?.requests ?? []).filter((r) => r.status === "pending"), [data]);
  const active = useMemo(
    () => (data?.requests ?? []).filter((r) => r.status === "approved" && r.expires_at && Date.parse(r.expires_at) > Date.now()),
    [data],
  );
  const history = useMemo(() => (data?.requests ?? []).filter((r) => !["pending"].includes(r.status)), [data]);

  const decide = async (id: string, decision: "approve" | "deny", hours: number, note: string) => {
    setBusy(true);
    try {
      await postJSON("/gatekeeper/submit", { action: "decide", request_id: id, decision, granted_hours: hours, note });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (id: string) => {
    setBusy(true);
    try {
      await postJSON("/gatekeeper/submit", { action: "revoke", request_id: id, note: "Revoked early from the console" });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    ["queue", `Review queue${pending.length ? ` (${pending.length})` : ""}`],
    ["active", `Active grants${active.length ? ` (${active.length})` : ""}`],
    ["request", "Request access"],
    ["audit", "Audit trail"],
  ] as const;

  return (
    <div className="grain min-h-screen">
      <title>Gatekeeper — just-in-time access</title>
      <div className="mx-auto max-w-6xl px-6 py-10">
        <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-6">
          <div>
            <a href={url("/suite")} className="font-mono text-[10px] uppercase tracking-[0.24em] text-bone/35 hover:text-amber-signal">← Suite</a>
            <h1 className="mt-2 font-display text-5xl leading-none tracking-tight">
              Gate<span className="text-amber-signal">keeper</span>
            </h1>
            <p className="mt-2 max-w-xl text-sm text-bone/55">
              Just-in-time privileged access. Every grant is requested with a reason, scored for risk, approved by a human, and revoked automatically when its window closes.
            </p>
          </div>
          <div className="text-right font-mono text-[11px] text-bone/40">
            <div>{data?.viewer ?? "…"}</div>
            <div className="mt-1">refreshed {data ? new Date(data.generated_at).toLocaleTimeString() : "…"}</div>
            <a href={url("/gatekeeper/data", { format: "csv" })} className="mt-2 inline-block border-b border-dotted border-bone/30 hover:text-amber-signal">
              Export access review CSV
            </a>
          </div>
        </header>

        {data?.stats ? (
          <section className="mt-8 grid grid-cols-2 gap-6 md:grid-cols-4 lg:grid-cols-6">
            <Stat label="Awaiting review" value={data.stats.pending} accent hint={`${data.stats.high_risk_pending} high or critical`} />
            <Stat label="Active grants" value={data.stats.active_grants} hint={`${data.stats.expiring_soon} expire within 4h`} />
            <Stat label="Median decision" value={data.stats.median_decision_minutes === null ? "—" : `${data.stats.median_decision_minutes}m`} hint="request to decision" />
            <Stat label="Auto-revoked" value={data.stats.standing_access_eliminated} hint="grants ended by policy" />
            <Stat label="Denied (30d)" value={data.stats.denied_30d} hint="with recorded reason" />
            <Stat label="Standing admin" value="0" hint="nothing is permanent" />
          </section>
        ) : null}

        <nav className="mt-10 flex flex-wrap gap-1 border-b border-white/10">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`-mb-px border-b-2 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] transition ${
                tab === key ? "border-amber-signal text-bone" : "border-transparent text-bone/40 hover:text-bone/70"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {error ? <p className="mt-6 rounded-sm border border-rose-500/40 bg-rose-500/10 p-3 font-mono text-xs text-rose-200">{error}</p> : null}

        <main className="mt-8 pb-20">
          {tab === "queue" ? (
            pending.length === 0 ? (
              <p className="py-16 text-center font-display text-2xl text-bone/30">Queue clear. No one is waiting on access.</p>
            ) : (
              <div className="space-y-4">
                {pending.map((r) => (
                  <ReviewCard key={r.id} request={r} viewer={data?.viewer ?? ""} busy={busy} onDecide={(d, h, n) => decide(r.id, d, h, n)} />
                ))}
              </div>
            )
          ) : null}

          {tab === "active" ? (
            active.length === 0 ? (
              <p className="py-16 text-center font-display text-2xl text-bone/30">No standing access. Nothing is currently granted.</p>
            ) : (
              <div className="overflow-hidden rounded-sm border border-white/10">
                <table className="w-full text-left text-sm">
                  <thead className="bg-ink-2 font-mono text-[10px] uppercase tracking-[0.14em] text-bone/40">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">System &amp; level</th>
                      <th className="px-4 py-3">Approved by</th>
                      <th className="px-4 py-3">Window</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {active.map((r) => (
                      <tr key={r.id} className="border-t border-white/5">
                        <td className="px-4 py-3 font-mono text-xs">{r.requester}</td>
                        <td className="px-4 py-3">
                          {r.system_name} <span className="text-bone/40">·</span> {r.level}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-bone/60">{r.decided_by}</td>
                        <td className="px-4 py-3 font-mono text-xs">
                          <span className={Date.parse(r.expires_at!) - Date.now() < 4 * 3600_000 ? "text-amber-signal" : "text-bone/70"}>{until(r.expires_at!)}</span>
                          <span className="ml-2 text-bone/35">{fmt(r.expires_at)}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button onClick={() => revoke(r.id)} disabled={busy} className="rounded-sm border border-white/15 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-bone/70 hover:border-rose-500/50 hover:text-rose-300 disabled:opacity-30">
                            Revoke now
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : null}

          {tab === "request" ? <RequestForm systems={data?.systems ?? []} onSubmitted={load} /> : null}

          {tab === "audit" ? (
            <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
              <div>
                <h2 className="font-display text-2xl">Every event, in order</h2>
                <ul className="mt-4 space-y-0">
                  {(data?.audit ?? []).map((a) => (
                    <li key={a.id} className="grid grid-cols-[7rem_1fr] gap-3 border-b border-white/5 py-2.5">
                      <span className="font-mono text-[11px] text-bone/35">{fmt(a.at)}</span>
                      <div>
                        <span className="font-mono text-[11px] text-amber-signal/80">{a.action}</span>
                        <span className="ml-2 font-mono text-[11px] text-bone/45">{a.entity_id}</span>
                        <div className="text-xs text-bone/65">{a.detail}</div>
                        <div className="font-mono text-[10px] text-bone/30">{a.actor}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="font-display text-2xl">Closed requests</h2>
                <ul className="mt-4 space-y-3">
                  {history.map((r) => (
                    <li key={r.id} className="rounded-sm border border-white/10 bg-ink-2/50 p-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-sm">{r.level} <span className="text-bone/40">on</span> {r.system_name}</span>
                        <Pill tone={r.status === "denied" ? "bad" : r.status === "approved" ? "good" : "neutral"}>{r.status}</Pill>
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-bone/40">{r.requester} · decided by {r.decided_by ?? "—"} · {fmt(r.decided_at)}</div>
                      {r.decision_note ? <p className="mt-2 text-xs text-bone/65">{r.decision_note}</p> : null}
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
