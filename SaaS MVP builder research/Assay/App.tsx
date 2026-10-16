import { useEffect, useMemo, useState } from "react";
import { getJSON, postJSON } from "./api";

type Finding = { severity: "Critical" | "High" | "Medium" | "Low"; title: string; detail: string; control: string };
type Vendor = {
  id: string; name: string; url: string | null; category: string; owner: string; requested_by: string;
  data_classes: string[]; touches_pii: boolean; touches_prod: boolean; sso: boolean; scim: boolean;
  annual_cost: number | null; evidence_text: string | null; stage: string;
  inherent_risk: number | null; residual_risk: number | null; tier: string | null;
  ai_summary: string | null; ai_findings: Finding[]; ai_questions: string[];
  decision_note: string | null; decided_by: string | null; created_at: string; reviewed_at: string | null; next_review: string | null;
};
type Stats = {
  in_flight: number; awaiting_ai: number; approved: number; rejected: number; reviews_due: number; overdue: number;
  portfolio_spend: number; pii_processors: number; no_scim: number; median_days_to_decision: number | null;
};
type Audit = { id: number; at: string; actor: string; action: string; entity_id: string; detail: string | null };
type Payload = { initialised: boolean; viewer: string; stats: Stats | null; vendors: Vendor[]; audit: Audit[] };

const STAGES = [
  { id: "reviewing", label: "In assessment" },
  { id: "questions", label: "With vendor" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
] as const;

const SEV: Record<string, string> = {
  Critical: "border-rose-500/50 text-rose-300 bg-rose-500/10",
  High: "border-orange-400/40 text-orange-300 bg-orange-400/10",
  Medium: "border-amber-300/40 text-amber-200 bg-amber-300/10",
  Low: "border-white/15 text-bone/60 bg-white/5",
};

const DATA_CLASSES = ["Customer PII", "Employee records", "Financial records", "Product telemetry", "Internal documents", "Source code", "Security logs", "Health data"];

const money = (n: number) => `$${n.toLocaleString()}`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—");

function RiskBar({ inherent, residual }: { inherent: number | null; residual: number | null }) {
  if (inherent === null) return <div className="font-mono text-[11px] text-bone/35">not yet assessed</div>;
  return (
    <div className="w-full max-w-xs">
      <div className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-bone/40">
        <span>inherent {inherent}</span>
        <span className="text-cyan-signal">residual {residual ?? "—"}</span>
      </div>
      <div className="relative mt-1.5 h-1.5 w-full rounded-full bg-white/10">
        <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${inherent}%` }} />
        {residual !== null ? <div className="absolute inset-y-0 left-0 rounded-full bg-cyan-signal" style={{ width: `${residual}%` }} /> : null}
      </div>
    </div>
  );
}

function VendorRow({ vendor, active, onSelect }: { vendor: Vendor; active: boolean; onSelect: () => void }) {
  const worst = ["Critical", "High", "Medium", "Low"].find((s) => vendor.ai_findings.some((f) => f.severity === s));
  return (
    <button
      onClick={onSelect}
      className={`w-full border-l-2 px-4 py-3.5 text-left transition ${active ? "border-cyan-signal bg-white/5" : "border-transparent hover:bg-white/[0.03]"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-display text-lg">{vendor.name}</span>
        {vendor.residual_risk === null ? (
          <span className="animate-pulse font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-signal/70">assessing</span>
        ) : (
          <span className="font-mono text-sm text-cyan-signal">{vendor.residual_risk}</span>
        )}
      </div>
      <div className="mt-0.5 truncate font-mono text-[11px] text-bone/40">
        {vendor.category} · {vendor.annual_cost ? money(vendor.annual_cost) + "/yr" : "cost tbd"}
        {worst ? ` · worst ${worst.toLowerCase()}` : ""}
      </div>
    </button>
  );
}

function Detail({ vendor, viewer, onChanged }: { vendor: Vendor; viewer: string; onChanged: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote("");
    setError(null);
  }, [vendor.id]);

  const act = async (decision: "approve" | "reject" | "questions") => {
    setBusy(true);
    setError(null);
    try {
      await postJSON("/assay/submit", { action: "decide", vendor_id: vendor.id, decision, note, review_in_months: 12 });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const acceptRisk = async (finding: Finding) => {
    setBusy(true);
    try {
      await postJSON("/assay/submit", { action: "accept_risk", vendor_id: vendor.id, finding: `${finding.severity}: ${finding.title}` });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rise">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-4xl leading-none">{vendor.name}</h2>
          <div className="mt-2 font-mono text-[11px] text-bone/45">
            {vendor.url ? <a href={vendor.url} target="_blank" rel="noreferrer" className="border-b border-dotted border-bone/30 hover:text-cyan-signal">{vendor.url.replace(/^https?:\/\//, "")}</a> : null}
            {vendor.url ? " · " : ""}requested by {vendor.requested_by} · owner {vendor.owner} · raised {day(vendor.created_at)}
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Stage</div>
          <div className="font-display text-2xl text-cyan-signal">{STAGES.find((s) => s.id === vendor.stage)?.label ?? vendor.stage}</div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 border-y border-white/10 py-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Risk</div>
          <div className="mt-2"><RiskBar inherent={vendor.inherent_risk} residual={vendor.residual_risk} /></div>
        </div>
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Tier</div>
          <div className="mt-1.5 text-sm text-bone/80">{vendor.tier ?? "pending assessment"}</div>
        </div>
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Data handled</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {vendor.data_classes.map((c) => <span key={c} className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-bone/70">{c}</span>)}
          </div>
        </div>
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Posture</div>
          <div className="mt-1.5 space-y-0.5 font-mono text-[11px]">
            <div className={vendor.sso ? "text-emerald-300" : "text-rose-300"}>{vendor.sso ? "SSO available" : "no SSO"}</div>
            <div className={vendor.scim ? "text-emerald-300" : "text-amber-200"}>{vendor.scim ? "SCIM available" : "no SCIM — manual offboarding"}</div>
            <div className={vendor.touches_prod ? "text-amber-200" : "text-bone/50"}>{vendor.touches_prod ? "connects to production" : "no production access"}</div>
            <div className={vendor.touches_pii ? "text-amber-200" : "text-bone/50"}>{vendor.touches_pii ? "processes customer PII" : "no customer PII"}</div>
          </div>
        </div>
      </div>

      {vendor.ai_summary ? (
        <section className="mt-6">
          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-signal/80">Assessment</div>
          <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-bone/85">{vendor.ai_summary}</p>
        </section>
      ) : (
        <p className="mt-6 animate-pulse font-mono text-xs text-cyan-signal/70">Reading the vendor's documentation and drafting findings…</p>
      )}

      {vendor.ai_findings.length ? (
        <section className="mt-7">
          <h3 className="font-display text-2xl">Findings</h3>
          <ul className="mt-3 space-y-2.5">
            {vendor.ai_findings.map((f, i) => (
              <li key={i} className={`rounded-sm border px-4 py-3 ${SEV[f.severity] ?? SEV.Low}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em]">{f.severity}</span>
                      {f.control ? <span className="font-mono text-[10px] text-bone/40">{f.control}</span> : null}
                    </div>
                    <div className="mt-1 text-sm text-bone/90">{f.title}</div>
                    {f.detail ? <p className="mt-1 text-xs text-bone/60">{f.detail}</p> : null}
                  </div>
                  <button
                    onClick={() => acceptRisk(f)}
                    disabled={busy}
                    className="shrink-0 rounded-sm border border-white/20 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-bone/60 transition hover:text-bone disabled:opacity-30"
                  >
                    Accept risk
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {vendor.ai_questions.length ? (
        <section className="mt-7">
          <h3 className="font-display text-2xl">Questions drafted for the vendor</h3>
          <ol className="mt-3 space-y-2">
            {vendor.ai_questions.map((q, i) => (
              <li key={i} className="flex gap-3 text-sm text-bone/80">
                <span className="font-mono text-xs text-cyan-signal/70">{String(i + 1).padStart(2, "0")}</span>
                <span>{q}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {vendor.evidence_text ? (
        <details className="mt-7 rounded-sm border border-white/10 bg-ink-2/60 p-4">
          <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.14em] text-bone/50">Evidence the assessment read</summary>
          <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-bone/60">{vendor.evidence_text}</p>
        </details>
      ) : null}

      <section className="mt-8 rounded-sm border border-white/10 bg-ink-2/50 p-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40">Reviewer decision</div>
        {vendor.decision_note ? <p className="mt-2 text-sm text-bone/70">Recorded: {vendor.decision_note}{vendor.decided_by ? ` — ${vendor.decided_by}` : ""}</p> : null}
        {vendor.next_review ? <p className="mt-1 font-mono text-[11px] text-bone/45">Next review {day(vendor.next_review)}</p> : null}
        <textarea
          value={note} onChange={(e) => setNote(e.target.value)} rows={2}
          placeholder="Conditions of approval, accepted risks, or the reason for rejection"
          className="mt-3 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 text-sm outline-none placeholder:text-bone/25 focus:border-cyan-signal"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => act("approve")} disabled={busy} className="rounded-sm bg-cyan-signal px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ink transition hover:brightness-110 disabled:opacity-30">
            Approve · review in 12 months
          </button>
          <button onClick={() => act("questions")} disabled={busy} className="rounded-sm border border-cyan-signal/50 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-signal transition hover:bg-cyan-signal/10 disabled:opacity-30">
            Send questions to vendor
          </button>
          <button onClick={() => act("reject")} disabled={busy} className="rounded-sm border border-rose-500/50 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-30">
            Reject
          </button>
        </div>
        {error ? <p className="mt-2 font-mono text-xs text-rose-300">{error}</p> : null}
        <p className="mt-3 font-mono text-[10px] text-bone/30">Acting as {viewer}. Every decision is written to the audit trail.</p>
      </section>
    </div>
  );
}

function Intake({ onSubmitted }: { onSubmitted: (id: string) => void }) {
  const [form, setForm] = useState({
    name: "", url: "", category: "Productivity", owner: "", annual_cost: "",
    touches_pii: false, touches_prod: false, sso: false, scim: false, evidence_text: "",
  });
  const [classes, setClasses] = useState<string[]>([]);
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  const submit = async () => {
    setState({ busy: true });
    try {
      const res = await postJSON<{ vendor: { id: string } }>("/assay/submit", {
        action: "submit", ...form, annual_cost: Number(form.annual_cost) || null, data_classes: classes,
      });
      setState({ busy: false });
      onSubmitted(res.vendor.id);
    } catch (e) {
      setState({ busy: false, error: (e as Error).message });
    }
  };

  const field = "mt-1.5 w-full rounded-sm border border-white/15 bg-ink px-3 py-2 text-sm outline-none placeholder:text-bone/25 focus:border-cyan-signal";
  const label = "block font-mono text-[10px] uppercase tracking-[0.16em] text-bone/40";

  return (
    <div className="max-w-3xl">
      <h2 className="font-display text-3xl">New vendor for review</h2>
      <p className="mt-2 max-w-xl text-sm text-bone/55">
        Paste whatever security documentation you have — the trust-page text, the SOC 2 scope note, the questionnaire response. The assessment reads it and drafts findings and follow-up questions within a minute.
      </p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label><span className={label}>Vendor name</span><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={field} placeholder="Northlight Analytics" /></label>
        <label><span className={label}>Website</span><input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} className={field} placeholder="https://" /></label>
        <label><span className={label}>Category</span>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={field}>
            {["Productivity", "Data", "Security", "Finance", "People", "Marketing", "Engineering", "Other"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label><span className={label}>Business owner</span><input value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} className={field} placeholder="team@example.com" /></label>
        <label><span className={label}>Annual cost (USD)</span><input value={form.annual_cost} onChange={(e) => setForm({ ...form, annual_cost: e.target.value })} className={field} placeholder="24000" /></label>
        <div>
          <span className={label}>Integration facts</span>
          <div className="mt-2 space-y-1.5">
            {([["touches_pii", "Processes customer PII"], ["touches_prod", "Connects to production"], ["sso", "Supports SAML SSO"], ["scim", "Supports SCIM"]] as const).map(([key, text]) => (
              <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-bone/75">
                <input type="checkbox" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} className="accent-cyan-signal" />
                {text}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-5">
        <span className={label}>Data classes handled</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {DATA_CLASSES.map((c) => {
            const on = classes.includes(c);
            return (
              <button
                key={c}
                onClick={() => setClasses(on ? classes.filter((x) => x !== c) : [...classes, c])}
                className={`rounded-full border px-3 py-1 text-xs transition ${on ? "border-cyan-signal bg-cyan-signal/15 text-cyan-signal" : "border-white/15 text-bone/60 hover:border-white/30"}`}
              >
                {c}
              </button>
            );
          })}
        </div>
      </div>
      <label className="mt-5 block">
        <span className={label}>Security documentation</span>
        <textarea value={form.evidence_text} onChange={(e) => setForm({ ...form, evidence_text: e.target.value })} rows={8} className={field} placeholder="SOC 2 Type II dated…, sub-processors…, encryption…, SSO/SCIM…, retention…" />
        <span className="mt-1 block text-xs text-bone/40">{form.evidence_text.trim().length}/60 characters minimum.</span>
      </label>
      <div className="mt-5 flex items-center gap-4">
        <button onClick={submit} disabled={state.busy || form.name.length < 2 || classes.length === 0 || form.evidence_text.trim().length < 60}
          className="rounded-sm bg-cyan-signal px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink transition hover:brightness-110 disabled:opacity-30">
          {state.busy ? "Submitting…" : "Send for assessment"}
        </button>
        {state.error ? <span className="font-mono text-xs text-rose-300">{state.error}</span> : null}
      </div>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"pipeline" | "intake" | "portfolio">("pipeline");

  const load = async () => {
    try {
      const payload = await getJSON<Payload>("/assay/data");
      setData(payload);
      setError(null);
      setSelected((current) => current ?? payload.vendors[0]?.id ?? null);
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

  const vendors = data?.vendors ?? [];
  const vendor = useMemo(() => vendors.find((v) => v.id === selected) ?? null, [vendors, selected]);
  const stats = data?.stats;

  return (
    <div className="grain min-h-screen">
      <title>Assay — third-party risk review</title>
      <div className="mx-auto max-w-[1500px] px-6 py-10 lg:px-10">
        <header className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-6">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.3em] text-cyan-signal/70">Assay</div>
            <h1 className="mt-1 font-display text-5xl leading-none tracking-tight">Third-party risk, reviewed</h1>
            <p className="mt-3 max-w-2xl text-sm text-bone/55">
              Every vendor that touches your data gets read, scored, tiered, and diarised for reassessment. Replaces the vendor-risk module you rent for $10–50k a year.
            </p>
          </div>
          <nav className="flex gap-1">
            {([["pipeline", "Pipeline"], ["intake", "New vendor"], ["portfolio", "Portfolio"]] as const).map(([id, text]) => (
              <button key={id} onClick={() => setView(id)}
                className={`rounded-sm border px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] transition ${view === id ? "border-cyan-signal text-cyan-signal" : "border-white/15 text-bone/50 hover:text-bone/80"}`}>
                {text}
              </button>
            ))}
          </nav>
        </header>

        {stats ? (
          <section className="mt-7 grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-6">
            {[
              ["In assessment", stats.in_flight, `${stats.awaiting_ai} waiting on the model`],
              ["Approved", stats.approved, `${stats.pii_processors} touch customer PII`],
              ["Reviews due (30d)", stats.reviews_due, `${stats.overdue} overdue`],
              ["Median decision", stats.median_days_to_decision === null ? "—" : `${stats.median_days_to_decision}d`, "submission to decision"],
              ["Portfolio spend", `$${Math.round(stats.portfolio_spend / 1000)}k`, "approved vendors, annualised"],
              ["Offboarding gap", stats.no_scim, "approved vendors without SCIM"],
            ].map(([label, value, hint]) => (
              <div key={String(label)} className="border-l border-white/10 pl-4">
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-bone/40">{label}</div>
                <div className="mt-1 font-display text-3xl leading-none text-cyan-signal">{value}</div>
                <div className="mt-1 text-xs text-bone/45">{hint}</div>
              </div>
            ))}
          </section>
        ) : null}

        {error ? <p className="mt-6 rounded-sm border border-rose-500/40 bg-rose-500/10 p-3 font-mono text-xs text-rose-200">{error}</p> : null}

        <main className="mt-9 pb-20">
          {view === "pipeline" ? (
            <div className="grid gap-8 lg:grid-cols-[19rem_1fr]">
              <aside className="rounded-sm border border-white/10 bg-ink-2/40">
                {STAGES.map((stage) => {
                  const group = vendors.filter((v) => v.stage === stage.id);
                  if (!group.length) return null;
                  return (
                    <div key={stage.id} className="border-b border-white/5 last:border-0">
                      <div className="flex items-center justify-between px-4 py-2.5">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-bone/40">{stage.label}</span>
                        <span className="font-mono text-[10px] text-bone/30">{group.length}</span>
                      </div>
                      {group.map((v) => <VendorRow key={v.id} vendor={v} active={v.id === selected} onSelect={() => setSelected(v.id)} />)}
                    </div>
                  );
                })}
              </aside>
              <section>{vendor ? <Detail vendor={vendor} viewer={data?.viewer ?? ""} onChanged={load} /> : <p className="text-bone/40">No vendors yet.</p>}</section>
            </div>
          ) : null}

          {view === "intake" ? (
            <Intake
              onSubmitted={(id) => {
                setSelected(id);
                setView("pipeline");
                load();
              }}
            />
          ) : null}

          {view === "portfolio" ? (
            <div className="grid gap-10 lg:grid-cols-[1.3fr_0.7fr]">
              <div className="overflow-hidden rounded-sm border border-white/10">
                <table className="w-full text-left text-sm">
                  <thead className="bg-ink-2 font-mono text-[10px] uppercase tracking-[0.14em] text-bone/40">
                    <tr>
                      <th className="px-4 py-3">Vendor</th>
                      <th className="px-4 py-3">Tier</th>
                      <th className="px-4 py-3">Residual</th>
                      <th className="px-4 py-3">Spend</th>
                      <th className="px-4 py-3">Next review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.filter((v) => v.stage === "approved").map((v) => {
                      const overdue = v.next_review && Date.parse(v.next_review) < Date.now();
                      return (
                        <tr key={v.id} className="cursor-pointer border-t border-white/5 hover:bg-white/[0.03]" onClick={() => { setSelected(v.id); setView("pipeline"); }}>
                          <td className="px-4 py-3">{v.name}<div className="font-mono text-[10px] text-bone/35">{v.owner}</div></td>
                          <td className="px-4 py-3 text-xs text-bone/70">{v.tier?.split("—")[0]}</td>
                          <td className="px-4 py-3 font-mono text-cyan-signal">{v.residual_risk ?? "—"}</td>
                          <td className="px-4 py-3 font-mono text-xs">{v.annual_cost ? money(v.annual_cost) : "—"}</td>
                          <td className={`px-4 py-3 font-mono text-xs ${overdue ? "text-rose-300" : "text-bone/60"}`}>{day(v.next_review)}{overdue ? " · overdue" : ""}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div>
                <h3 className="font-display text-2xl">Audit trail</h3>
                <ul className="mt-3">
                  {(data?.audit ?? []).slice(0, 40).map((a) => (
                    <li key={a.id} className="border-b border-white/5 py-2.5">
                      <div className="font-mono text-[11px] text-cyan-signal/80">{a.action}<span className="ml-2 text-bone/35">{day(a.at)}</span></div>
                      <div className="text-xs text-bone/65">{a.detail}</div>
                      <div className="font-mono text-[10px] text-bone/30">{a.actor}</div>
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
