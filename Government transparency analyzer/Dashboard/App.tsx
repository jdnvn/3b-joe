import { useEffect, useMemo, useState } from "react";

type Flag = {
  category: string;
  severity: "low" | "medium" | "high";
  claim: string;
  evidence: string;
  explanation: string;
};

type Doc = {
  id: string;
  source: string;
  title: string;
  page_url: string | null;
  doc_url: string;
  published: string | null;
  fetched_at: string;
  status: string;
  text_chars: number | null;
  summary: string | null;
  interest_score: number | null;
  flags: Flag[];
  analyzed_at: string | null;
  error: string | null;
};

type Payload = {
  documents: Doc[];
  stats: { total: number; analyzed: number; pending: number; flagged: number };
};

const BASE = (window.__ROUTE_PATH__ ?? "").replace(/\/foia-dashboard$/, "");
const API = BASE + "/foia-api";
const ASK = BASE + "/foia-ask";

const SEVERITY_STYLES: Record<string, string> = {
  high: "bg-red-100 text-red-800 border-red-300",
  medium: "bg-amber-100 text-amber-800 border-amber-300",
  low: "bg-slate-100 text-slate-600 border-slate-300",
};

function scoreColor(s: number | null) {
  if (s == null) return "bg-slate-200 text-slate-500";
  if (s > 80) return "bg-red-600 text-white";
  if (s > 50) return "bg-orange-500 text-white";
  if (s > 20) return "bg-amber-400 text-slate-900";
  return "bg-slate-300 text-slate-700";
}

function categoryLabel(c: string) {
  return c.replace(/_/g, " ");
}

export default function App() {
  const [data, setData] = useState<Payload | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [source, setSource] = useState<string>("all");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch(API)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setErr(String(e)));
  }, []);

  const sources = useMemo(
    () => (data ? Array.from(new Set(data.documents.map((d) => d.source))).sort() : []),
    [data],
  );

  const docs = useMemo(() => {
    if (!data) return [];
    const q = query.toLowerCase();
    return data.documents.filter(
      (d) =>
        (source === "all" || d.source === source) &&
        (!flaggedOnly || d.flags.length > 0) &&
        (!q ||
          d.title.toLowerCase().includes(q) ||
          (d.summary ?? "").toLowerCase().includes(q) ||
          d.flags.some((f) => (f.claim + f.explanation).toLowerCase().includes(q))),
    );
  }, [data, source, flaggedOnly, query]);

  useEffect(() => {
    document.title = "FOIA Transparency Dashboard";
  }, []);

  if (err)
    return (
      <div className="mx-auto mt-20 max-w-lg rounded-lg border border-red-300 bg-red-50 p-6 text-red-800">
        Failed to load findings: {err}
      </div>
    );
  if (!data) return <div className="mt-20 text-center text-slate-500">Loading declassified findings…</div>;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-slate-900 px-6 py-6 text-white">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-2xl font-bold tracking-tight">FOIA Transparency Dashboard</h1>
          <p className="mt-1 text-sm text-slate-300">
            Scraped government releases, analyzed by AI for legally questionable conduct
          </p>
          <div className="mt-4 flex flex-wrap gap-6 text-sm">
            <Stat label="Documents" value={data.stats.total} />
            <Stat label="Analyzed" value={data.stats.analyzed} />
            <Stat label="Awaiting analysis" value={data.stats.pending} />
            <Stat label="Flagged" value={data.stats.flagged} accent />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-6">
        <AskPanel />

        <div className="mb-5 flex flex-wrap items-center gap-3">
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All sources</option>
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, summaries, findings…"
            className="w-72 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />
            Flagged only
          </label>
          <span className="ml-auto text-sm text-slate-500">{docs.length} shown</span>
        </div>

        {docs.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
            No documents yet. Run “Fetch new documents” to start scraping.
          </div>
        )}

        <ul className="space-y-3">
          {docs.map((d) => (
            <li key={d.id} className="rounded-lg border border-slate-200 bg-white shadow-sm">
              <button
                onClick={() => setOpen(open === d.id ? null : d.id)}
                className="flex w-full items-start gap-4 px-5 py-4 text-left"
              >
                <span
                  className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${scoreColor(d.interest_score)}`}
                  title="Interest score"
                >
                  {d.interest_score ?? "–"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{d.title}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {d.source}
                    {d.published ? ` · ${d.published}` : ""} · {d.status}
                    {d.flags.length > 0 && (
                      <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 font-medium text-red-700">
                        {d.flags.length} flag{d.flags.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </span>
                  {d.summary && <span className="mt-1 block text-sm text-slate-600">{d.summary}</span>}
                </span>
                <span className="mt-1 text-slate-400">{open === d.id ? "▾" : "▸"}</span>
              </button>

              {open === d.id && (
                <div className="border-t border-slate-100 px-5 py-4">
                  {d.error && (
                    <p className="mb-3 rounded bg-red-50 p-2 text-xs text-red-700">Analysis error: {d.error}</p>
                  )}
                  {d.flags.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      {d.status === "analyzed"
                        ? "No legally questionable conduct flagged in this document."
                        : "Not analyzed yet."}
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {d.flags.map((f, i) => (
                        <li key={i} className={`rounded-md border p-3 ${SEVERITY_STYLES[f.severity] ?? SEVERITY_STYLES.low}`}>
                          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
                            <span>{categoryLabel(f.category)}</span>
                            <span className="rounded bg-white/60 px-1.5 py-0.5">{f.severity}</span>
                          </div>
                          <p className="text-sm font-medium">{f.claim}</p>
                          {f.evidence && <blockquote className="mt-1 border-l-2 border-current pl-2 text-sm italic">“{f.evidence}”</blockquote>}
                          <p className="mt-1 text-sm">{f.explanation}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-4 flex gap-4 text-sm">
                    <a href={d.doc_url} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                      Original document
                    </a>
                    {d.page_url && (
                      <a href={d.page_url} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                        Source page
                      </a>
                    )}
                    <a href={`${API}?text=${d.id}`} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                      Extracted text
                    </a>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        <p className="mt-8 text-center text-xs text-slate-400">
          AI-generated analysis — verify flagged claims against the original documents before drawing conclusions.
        </p>
      </main>
    </div>
  );
}

type ChatBlock =
  | { kind: "text"; text: string }
  | { kind: "reasoning"; text: string }
  | { kind: "tool"; name: string; input: string; done: boolean };

type ChatTurn = { role: "user" | "assistant"; text?: string; blocks?: ChatBlock[] };

function AskPanel() {
  const [expanded, setExpanded] = useState(true);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const message = input.trim();
    if (!message || busy) return;
    setInput("");
    setError(null);
    setBusy(true);
    setTurns((t) => [...t, { role: "user", text: message }, { role: "assistant", blocks: [] }]);

    const update = (fn: (blocks: ChatBlock[]) => ChatBlock[]) =>
      setTurns((t) => {
        const copy = t.slice();
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = { ...last, blocks: fn(last.blocks ?? []) };
        return copy;
      });

    try {
      const res = await fetch(ASK, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, conversation_id: convId ?? undefined }),
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: any;
          try {
            ev = JSON.parse(line);
          } catch {
            continue;
          }
          if (ev.type === "conversation") setConvId(ev.conversationId);
          else if (ev.type === "text-delta")
            update((b) => {
              const last = b[b.length - 1];
              if (last?.kind === "text") return [...b.slice(0, -1), { ...last, text: last.text + ev.text }];
              return [...b, { kind: "text", text: ev.text }];
            });
          else if (ev.type === "reasoning-delta")
            update((b) => {
              const last = b[b.length - 1];
              if (last?.kind === "reasoning") return [...b.slice(0, -1), { ...last, text: last.text + ev.text }];
              return [...b, { kind: "reasoning", text: ev.text }];
            });
          else if (ev.type === "tool-call")
            update((b) => [...b, { kind: "tool", name: ev.toolName, input: JSON.stringify(ev.input), done: false }]);
          else if (ev.type === "tool-result" || ev.type === "tool-error")
            update((b) => b.map((x) => (x.kind === "tool" && !x.done ? { ...x, done: true } : x)));
          else if (ev.type === "error") setError(ev.error);
        }
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-6 rounded-lg border border-indigo-200 bg-white shadow-sm">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-5 py-3 text-left"
      >
        <span className="font-semibold text-indigo-900">Ask the archive</span>
        <span className="text-xs text-slate-500">
          Semantic search + AI over every scraped document {expanded ? "▾" : "▸"}
        </span>
      </button>
      {expanded && (
        <div className="border-t border-indigo-100 px-5 py-4">
          {turns.length === 0 && (
            <p className="mb-3 text-sm text-slate-500">
              Try: “What did the FBI do to MLK?”, “What do the JFK files say about the CIA?”, “Any UFO documents?”
            </p>
          )}
          <div className="max-h-96 space-y-3 overflow-y-auto">
            {turns.map((t, i) =>
              t.role === "user" ? (
                <p key={i} className="ml-auto w-fit max-w-[85%] rounded-lg bg-indigo-600 px-3 py-2 text-sm text-white">
                  {t.text}
                </p>
              ) : (
                <div key={i} className="space-y-2">
                  {(t.blocks ?? []).map((b, j) =>
                    b.kind === "tool" ? (
                      <p key={j} className="text-xs text-slate-500">
                        {b.done ? "✓" : "⋯"} <span className="font-mono">{b.name}</span>
                        <span className="text-slate-400"> {b.input.slice(0, 120)}</span>
                      </p>
                    ) : b.kind === "reasoning" ? (
                      <p key={j} className="text-xs italic text-slate-400">{b.text}</p>
                    ) : (
                      <div key={j} className="whitespace-pre-wrap rounded-lg bg-slate-100 px-3 py-2 text-sm">
                        {b.text}
                      </div>
                    ),
                  )}
                  {busy && i === turns.length - 1 && (t.blocks ?? []).length === 0 && (
                    <p className="text-xs text-slate-400">Thinking…</p>
                  )}
                </div>
              ),
            )}
          </div>
          {error && <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700">{error}</p>}
          <div className="mt-3 flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Ask a question about the documents…"
              className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
              disabled={busy}
            />
            <button
              onClick={send}
              disabled={busy || !input.trim()}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy ? "…" : "Ask"}
            </button>
            {turns.length > 0 && (
              <button
                onClick={() => {
                  setTurns([]);
                  setConvId(null);
                  setError(null);
                }}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-600"
                disabled={busy}
              >
                New chat
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <span>
      <span className={`text-xl font-bold ${accent ? "text-red-400" : ""}`}>{value}</span>{" "}
      <span className="text-slate-400">{label}</span>
    </span>
  );
}
