import { useEffect, useMemo, useRef, useState } from "react";
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  apiUrl,
  getJson,
  postJson,
  repName,
  scoreColor,
  setRepName,
  withBranch,
  type Library,
  type RunDetail,
  type Scenario,
} from "./lib";

const DIFFICULTY_ORDER = ["easy", "moderate", "hard", "brutal"];
const CHANNEL_GLYPH: Record<string, string> = { chat: "▣", email: "✉", phone: "☎" };

function Header() {
  return (
    <header className="border-b border-line px-6 py-4 flex items-baseline justify-between">
      <Link to={withBranch("/")} className="group">
        <span className="font-display text-2xl font-semibold tracking-tight text-cream">
          Switchboard
        </span>
        <span className="ml-3 text-[11px] uppercase tracking-[0.25em] text-fade group-hover:text-signal transition-colors">
          CX simulation &amp; QA
        </span>
      </Link>
      <nav className="flex gap-6 text-xs uppercase tracking-widest">
        <Link to={withBranch("/")} className="text-fade hover:text-cream transition-colors">
          Floor
        </Link>
        <Link
          to={withBranch("/benchmark")}
          className="text-signal hover:text-cream transition-colors"
        >
          Human vs AI
        </Link>
      </nav>
    </header>
  );
}

function useLibrary(): [Library | null, string | null] {
  const [lib, setLib] = useState<Library | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getJson<Library>(apiUrl("library")).then(setLib).catch((e) => setError(String(e)));
  }, []);
  return [lib, error];
}

function DifficultyPips({ level }: { level: string }) {
  const n = DIFFICULTY_ORDER.indexOf(level) + 1;
  return (
    <span className="flex gap-1 items-center" title={level}>
      {DIFFICULTY_ORDER.map((_, i) => (
        <span
          key={i}
          className={`h-1.5 w-1.5 rounded-full ${i < n ? "bg-signal" : "bg-line"}`}
        />
      ))}
      <span className="ml-2 text-[10px] uppercase tracking-widest text-fade">{level}</span>
    </span>
  );
}

function Big({ value }: { value: number }) {
  return (
    <span className={`font-display text-4xl font-semibold ${scoreColor(value)}`}>
      {value.toFixed(0)}
    </span>
  );
}

function Home() {
  const [lib, error] = useLibrary();
  if (error) return <Fault message={error} />;
  if (!lib) return <Loading label="loading the floor" />;

  const humanRuns = lib.runs.filter((r) => r.participant.type === "human");
  const aiRuns = lib.runs.filter((r) => r.participant.type === "ai");
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const humanAvg = avg(humanRuns.map((r) => r.overall));
  const aiAvg = avg(aiRuns.map((r) => r.overall));

  const criterionAverages = (lib.scenarios[0]?.rubric ?? []).map((c) => ({
    ...c,
    human: avg(
      humanRuns.flatMap((r) => r.criteria.filter((x) => x.id === c.id).map((x) => x.score))
    ),
  }));

  return (
    <main className="px-6 py-8 max-w-6xl mx-auto space-y-12">
      <title>Switchboard — CX simulation floor</title>
      <section className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line border border-line">
        {[
          ["Simulations run", lib.runs.length ? String(lib.runs.length) : "0", "text-cream"],
          ["Human average", humanAvg === null ? "—" : humanAvg.toFixed(1), humanAvg === null ? "text-fade" : scoreColor(humanAvg)],
          ["AI rep average", aiAvg === null ? "—" : aiAvg.toFixed(1), aiAvg === null ? "text-fade" : scoreColor(aiAvg)],
          ["Scenarios live", String(lib.scenarios.length), "text-cream"],
        ].map(([label, value, cls]) => (
          <div key={label} className="bg-panel p-5">
            <div className={`font-display text-4xl font-semibold ${cls}`}>{value}</div>
            <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-fade">{label}</div>
          </div>
        ))}
      </section>

      <section>
        <h2 className="font-display text-xl text-cream mb-1">Take a simulation</h2>
        <p className="text-xs text-fade mb-5">
          A model plays the customer — persona, mood, and a root cause it won't volunteer. You play
          support. The grader scores you against the rubric when you end the session.
        </p>
        <div className="grid md:grid-cols-2 gap-4">
          {[...lib.scenarios]
            .sort(
              (a, b) =>
                DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty)
            )
            .map((s) => (
              <ScenarioCard key={s.id} scenario={s} />
            ))}
        </div>
      </section>

      {criterionAverages.some((c) => c.human !== null) && (
        <section>
          <h2 className="font-display text-xl text-cream mb-5">Skill profile — humans</h2>
          <div className="space-y-3">
            {criterionAverages.map((c) => (
              <div key={c.id} className="flex items-center gap-4">
                <span className="w-44 shrink-0 text-xs text-fade">{c.name}</span>
                <div className="flex-1 h-2 bg-panel border border-line">
                  <div
                    className="h-full bg-signal transition-all duration-700"
                    style={{ width: `${c.human ?? 0}%` }}
                  />
                </div>
                <span className={`w-10 text-right text-sm ${scoreColor(c.human ?? 0)}`}>
                  {c.human === null ? "—" : c.human.toFixed(0)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {lib.runs.length > 0 && (
        <section>
          <h2 className="font-display text-xl text-cream mb-5">Recent sessions</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.2em] text-fade border-b border-line">
                <th className="py-2 pr-4 font-normal">Rep</th>
                <th className="py-2 pr-4 font-normal">Scenario</th>
                <th className="py-2 pr-4 font-normal">When</th>
                <th className="py-2 text-right font-normal">Score</th>
              </tr>
            </thead>
            <tbody>
              {lib.runs.slice(0, 20).map((r) => (
                <tr key={r.id} className="border-b border-line/50 hover:bg-panel transition-colors">
                  <td className="py-2.5 pr-4">
                    <Link to={withBranch(`/run/${r.id}`)} className="text-cream hover:text-signal">
                      {r.participant.name}
                    </Link>
                    {r.participant.type === "ai" && (
                      <span className="ml-2 text-[9px] uppercase tracking-widest border border-signal text-signal px-1.5 py-0.5">
                        AI
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-fade">
                    {lib.scenarios.find((s) => s.id === r.scenarioId)?.title ?? r.scenarioId}
                  </td>
                  <td className="py-2.5 pr-4 text-fade">
                    {new Date(r.createdAt).toLocaleString()}
                  </td>
                  <td className={`py-2.5 text-right font-semibold ${scoreColor(r.overall)}`}>
                    {r.overall.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}

function ScenarioCard({ scenario }: { scenario: Scenario }) {
  return (
    <Link
      to={withBranch(`/sim/${scenario.id}`)}
      className="group block border border-line bg-panel p-5 hover:border-signal transition-colors"
    >
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-display text-lg text-cream leading-snug group-hover:text-signal transition-colors">
          {scenario.title}
        </h3>
        <span className="text-fade text-lg" title={scenario.channel}>
          {CHANNEL_GLYPH[scenario.channel] ?? "•"}
        </span>
      </div>
      <p className="mt-2 text-xs text-fade leading-relaxed">{scenario.situation}</p>
      <div className="mt-4 flex items-center justify-between">
        <DifficultyPips level={scenario.difficulty} />
        <span className="text-[10px] uppercase tracking-widest text-fade">
          {scenario.persona.name} · {scenario.persona.company}
        </span>
      </div>
    </Link>
  );
}

type Turn = { role: "customer" | "rep"; text: string };

function Sim() {
  const { scenarioId = "" } = useParams();
  const navigate = useNavigate();
  const [lib] = useLibrary();
  const scenario = lib?.scenarios.find((s) => s.id === scenarioId);
  const [name, setName] = useState(repName());
  const [named, setNamed] = useState(Boolean(repName()));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conversationId = useRef<string | null>(null);
  const started = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, streamingText]);

  async function streamCustomer(body: Record<string, unknown>) {
    setStreamingText("");
    const res = await fetch(apiUrl("customer"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) throw new Error(`customer sim returned ${res.status}`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        let event: { type?: string; text?: string; conversationId?: string; error?: string };
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === "conversation" && event.conversationId) {
          conversationId.current = event.conversationId;
        } else if (event.type === "text-delta" && event.text) {
          text += event.text;
          setStreamingText(text);
        } else if (event.type === "error") {
          throw new Error(event.error ?? "simulation error");
        }
      }
    }
    setStreamingText(null);
    if (text.trim()) setTurns((t) => [...t, { role: "customer", text: text.trim() }]);
  }

  useEffect(() => {
    if (!named || started.current) return;
    started.current = true;
    streamCustomer({ scenarioId, start: true }).catch((e) => setError(String(e)));
  }, [named, scenarioId]);

  async function send() {
    const text = draft.trim();
    if (!text || streamingText !== null || !conversationId.current) return;
    setDraft("");
    setTurns((t) => [...t, { role: "rep", text }]);
    try {
      await streamCustomer({
        scenarioId,
        conversationId: conversationId.current,
        message: text,
      });
    } catch (e) {
      setError(String(e));
    }
  }

  async function endAndScore() {
    if (turns.filter((t) => t.role === "rep").length === 0) return;
    setScoring(true);
    try {
      const result = await postJson<{ runId: string }>(apiUrl("score"), {
        scenarioId,
        participant: { type: "human", name },
        transcript: turns,
      });
      navigate(withBranch(`/run/${result.runId}`));
    } catch (e) {
      setError(String(e));
      setScoring(false);
    }
  }

  if (!lib) return <Loading label="loading scenario" />;
  if (!scenario) return <Fault message={`Unknown scenario: ${scenarioId}`} />;

  if (!named) {
    return (
      <main className="px-6 py-16 max-w-md mx-auto">
        <title>Switchboard — sign in to the floor</title>
        <h1 className="font-display text-2xl text-cream mb-2">Who's taking the seat?</h1>
        <p className="text-xs text-fade mb-6">Your name goes on the scorecard and leaderboard.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            setRepName(name.trim());
            setNamed(true);
          }}
          className="flex gap-2"
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Joe"
            className="flex-1 bg-panel border border-line px-3 py-2 text-cream placeholder:text-fade focus:border-signal outline-none"
          />
          <button className="bg-signal text-ink px-4 py-2 text-xs uppercase tracking-widest font-semibold hover:bg-cream transition-colors">
            Begin
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="px-6 py-6 max-w-3xl mx-auto flex flex-col" style={{ minHeight: "calc(100vh - 61px)" }}>
      <title>{`Switchboard — ${scenario.title}`}</title>
      <div className="border border-line bg-panel px-4 py-3 mb-4 flex items-center justify-between gap-4">
        <div>
          <div className="text-cream text-sm font-semibold">
            {scenario.persona.name} · {scenario.persona.role}, {scenario.persona.company}
          </div>
          <div className="text-[11px] text-fade mt-0.5">
            {CHANNEL_GLYPH[scenario.channel]} {scenario.channel} — {scenario.situation}
          </div>
        </div>
        <DifficultyPips level={scenario.difficulty} />
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto pb-4">
        {turns.map((t, i) => (
          <Bubble key={i} turn={t} personaName={scenario.persona.name} repLabel={name} />
        ))}
        {streamingText !== null && (
          <Bubble
            turn={{ role: "customer", text: streamingText || "…" }}
            personaName={scenario.persona.name}
            repLabel={name}
            live
          />
        )}
        <div ref={bottom} />
      </div>

      {error && <div className="text-signal text-xs mb-2">{error}</div>}

      <div className="border-t border-line pt-3 flex gap-2 items-end sticky bottom-0 bg-ink pb-4">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={2}
          placeholder={streamingText !== null ? `${scenario.persona.name} is typing…` : "Reply as support…"}
          className="flex-1 bg-panel border border-line px-3 py-2 text-sm text-cream placeholder:text-fade focus:border-signal outline-none resize-none"
        />
        <div className="flex flex-col gap-2">
          <button
            onClick={send}
            disabled={streamingText !== null || !draft.trim()}
            className="bg-cream text-ink px-4 py-2 text-xs uppercase tracking-widest font-semibold disabled:opacity-30 hover:bg-signal transition-colors"
          >
            Send
          </button>
          <button
            onClick={endAndScore}
            disabled={scoring || turns.filter((t) => t.role === "rep").length === 0}
            className="border border-signal text-signal px-4 py-2 text-xs uppercase tracking-widest disabled:opacity-30 hover:bg-signal hover:text-ink transition-colors"
          >
            {scoring ? "Scoring…" : "End & score"}
          </button>
        </div>
      </div>
    </main>
  );
}

function Bubble({
  turn,
  personaName,
  repLabel,
  live,
}: {
  turn: Turn;
  personaName: string;
  repLabel: string;
  live?: boolean;
}) {
  const isRep = turn.role === "rep";
  return (
    <div className={`flex ${isRep ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] border px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
          isRep
            ? "bg-panel-2 border-line text-cream"
            : `bg-panel border-line text-cream/90 ${live ? "border-signal/60" : ""}`
        }`}
      >
        <div className="text-[9px] uppercase tracking-[0.2em] text-fade mb-1.5">
          {isRep ? repLabel || "You" : personaName}
          {live && <span className="ml-2 text-signal animate-pulse">●</span>}
        </div>
        {turn.text}
      </div>
    </div>
  );
}

function Run() {
  const { runId = "" } = useParams();
  const [run, setRun] = useState<RunDetail | null>(null);
  const [lib] = useLibrary();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getJson<RunDetail>(apiUrl("library", { run: runId }))
      .then(setRun)
      .catch((e) => setError(String(e)));
  }, [runId]);

  if (error) return <Fault message={error} />;
  if (!run || !lib) return <Loading label="pulling the scorecard" />;
  const scenario = lib.scenarios.find((s) => s.id === run.scenarioId);

  return (
    <main className="px-6 py-8 max-w-4xl mx-auto space-y-10">
      <title>{`Switchboard — scorecard ${run.participant.name}`}</title>
      <section className="flex items-end justify-between gap-6 flex-wrap">
        <div>
          <div className="text-[10px] uppercase tracking-[0.25em] text-fade mb-2">Scorecard</div>
          <h1 className="font-display text-3xl text-cream leading-tight">
            {run.participant.name}
            {run.participant.type === "ai" && (
              <span className="ml-3 align-middle text-[10px] uppercase tracking-widest border border-signal text-signal px-2 py-1">
                AI rep
              </span>
            )}
          </h1>
          <div className="text-xs text-fade mt-2">
            {scenario?.title ?? run.scenarioId} · {new Date(run.createdAt).toLocaleString()}
          </div>
        </div>
        <div className="text-right">
          <Big value={run.overall} />
          <div className="text-[10px] uppercase tracking-[0.2em] text-fade">weighted overall</div>
        </div>
      </section>

      <section className="border border-signal/40 bg-panel p-5">
        <div className="text-[10px] uppercase tracking-[0.25em] text-signal mb-2">
          Headline coaching point
        </div>
        <p className="text-sm text-cream leading-relaxed">{run.score.headlineCoachingPoint}</p>
        <p className="text-xs text-fade leading-relaxed mt-3">{run.score.summary}</p>
      </section>

      <section className="space-y-4">
        {run.score.criteria.map((c) => (
          <div key={c.id} className="border border-line bg-panel p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm text-cream font-semibold">
                {c.name}
                <span className="ml-2 text-[10px] text-fade">weight {c.weight}</span>
              </h3>
              <span className={`font-display text-2xl font-semibold ${scoreColor(c.score)}`}>
                {c.score}
              </span>
            </div>
            <div className="h-1.5 bg-ink border border-line mb-3">
              <div className="h-full bg-signal" style={{ width: `${c.score}%` }} />
            </div>
            {c.evidence.length > 0 && (
              <ul className="space-y-1 mb-3">
                {c.evidence.map((q, i) => (
                  <li key={i} className="text-xs text-fade italic border-l-2 border-line pl-3">
                    “{q}”
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-cream/80 leading-relaxed">{c.coaching}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="font-display text-xl text-cream mb-4">Transcript</h2>
        <div className="space-y-3">
          {run.transcript.map((t, i) => (
            <Bubble
              key={i}
              turn={t}
              personaName={scenario?.persona.name ?? "Customer"}
              repLabel={run.participant.name}
            />
          ))}
        </div>
      </section>
    </main>
  );
}

function Benchmark() {
  const [lib, libError] = useLibrary();
  const navigate = useNavigate();
  const [scenarioId, setScenarioId] = useState("");
  const [phase, setPhase] = useState<"idle" | "simulating" | "scoring">("idle");
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (!scenarioId) return;
    setError(null);
    setPhase("simulating");
    try {
      const sim = await postJson<{ transcript: Turn[]; closed: boolean }>(apiUrl("benchmark"), {
        scenarioId,
      });
      setPhase("scoring");
      const scored = await postJson<{ runId: string }>(apiUrl("score"), {
        scenarioId,
        participant: { type: "ai", name: "AI rep (claude-sonnet-5)" },
        transcript: sim.transcript,
      });
      navigate(withBranch(`/run/${scored.runId}`));
    } catch (e) {
      setError(String(e));
      setPhase("idle");
    }
  }

  if (libError) return <Fault message={libError} />;
  if (!lib) return <Loading label="loading benchmark" />;

  const rubric = lib.scenarios[0]?.rubric ?? [];
  const humanRuns = lib.runs.filter((r) => r.participant.type === "human");
  const aiRuns = lib.runs.filter((r) => r.participant.type === "ai");
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const rows = rubric.map((c) => ({
    name: c.name,
    human: avg(humanRuns.flatMap((r) => r.criteria.filter((x) => x.id === c.id).map((x) => x.score))),
    ai: avg(aiRuns.flatMap((r) => r.criteria.filter((x) => x.id === c.id).map((x) => x.score))),
  }));
  rows.push({
    name: "Weighted overall",
    human: avg(humanRuns.map((r) => r.overall)),
    ai: avg(aiRuns.map((r) => r.overall)),
  });

  return (
    <main className="px-6 py-8 max-w-4xl mx-auto space-y-10">
      <title>Switchboard — human vs AI benchmark</title>
      <section>
        <div className="text-[10px] uppercase tracking-[0.25em] text-signal mb-2">The future</div>
        <h1 className="font-display text-3xl text-cream leading-tight max-w-xl">
          Run the AI rep through the same scenarios, graded by the same rubric.
        </h1>
        <p className="text-xs text-fade mt-3 max-w-xl leading-relaxed">
          Whoever grades humans and AI on one scorecard owns the handover decision. This page is
          that scorecard: pick a scenario, let an AI rep work it against the simulated customer,
          and compare criterion by criterion.
        </p>
      </section>

      <section className="border border-line bg-panel p-5 flex flex-wrap items-center gap-3">
        <select
          value={scenarioId}
          onChange={(e) => setScenarioId(e.target.value)}
          disabled={phase !== "idle"}
          className="bg-ink border border-line text-cream text-sm px-3 py-2 focus:border-signal outline-none"
        >
          <option value="">Pick a scenario…</option>
          {lib.scenarios.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} ({s.difficulty})
            </option>
          ))}
        </select>
        <button
          onClick={run}
          disabled={!scenarioId || phase !== "idle"}
          className="bg-signal text-ink px-5 py-2 text-xs uppercase tracking-widest font-semibold disabled:opacity-30 hover:bg-cream transition-colors"
        >
          {phase === "idle" && "Run AI rep"}
          {phase === "simulating" && "Simulating conversation…"}
          {phase === "scoring" && "Grading transcript…"}
        </button>
        {phase !== "idle" && (
          <span className="text-[11px] text-fade animate-pulse">
            {phase === "simulating"
              ? "two models are talking to each other — this takes a minute or two"
              : "the grader is reading the transcript"}
          </span>
        )}
        {error && <span className="text-signal text-xs">{error}</span>}
      </section>

      <section>
        <h2 className="font-display text-xl text-cream mb-4">Averages to date</h2>
        {humanRuns.length === 0 && aiRuns.length === 0 ? (
          <p className="text-xs text-fade">No graded runs yet — take a simulation or run the AI rep.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-[0.2em] text-fade border-b border-line">
                <th className="py-2 pr-4 font-normal">Criterion</th>
                <th className="py-2 pr-4 text-right font-normal">Humans ({humanRuns.length})</th>
                <th className="py-2 text-right font-normal">AI rep ({aiRuns.length})</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="border-b border-line/50">
                  <td className="py-2.5 pr-4 text-cream">{row.name}</td>
                  <td className={`py-2.5 pr-4 text-right ${row.human === null ? "text-fade" : scoreColor(row.human)}`}>
                    {row.human === null ? "—" : row.human.toFixed(1)}
                  </td>
                  <td className={`py-2.5 text-right ${row.ai === null ? "text-fade" : scoreColor(row.ai)}`}>
                    {row.ai === null ? "—" : row.ai.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <main className="px-6 py-24 text-center">
      <span className="text-signal animate-pulse text-xs uppercase tracking-[0.3em]">{label}…</span>
    </main>
  );
}

function Fault({ message }: { message: string }) {
  return (
    <main className="px-6 py-24 max-w-lg mx-auto text-center">
      <div className="text-signal text-xs uppercase tracking-[0.3em] mb-3">Fault</div>
      <p className="text-sm text-fade break-words">{message}</p>
    </main>
  );
}

export default function App() {
  return (
    <div className="min-h-screen bg-ink text-cream selection:bg-signal selection:text-ink">
      <BrowserRouter basename={(window as unknown as { __ROUTE_PATH__: string }).__ROUTE_PATH__}>
        <Header />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/sim/:scenarioId" element={<Sim />} />
          <Route path="/run/:runId" element={<Run />} />
          <Route path="/benchmark" element={<Benchmark />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}
