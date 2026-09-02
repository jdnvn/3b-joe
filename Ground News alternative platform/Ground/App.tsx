import { useEffect, useMemo, useState } from "react";

type Bias = "left" | "lean_left" | "center" | "lean_right" | "right";

interface ApiArticle {
  source: string;
  bias: Bias;
  title: string;
  link: string;
  published: number;
}

interface Story {
  id: string;
  title: string;
  summary: string;
  updated: number;
  total: number;
  counts: Record<Bias, number>;
  blindspot: "left" | "right" | null;
  articles: ApiArticle[];
}

interface ApiData {
  generatedAt: number;
  sourceCount: number;
  articleCount: number;
  stories: Story[];
}

const API_URL = ((window as any).__ROUTE_PATH__ as string).replace(/\/ground$/, "/ground-api");

const BIAS_META: Record<Bias, { label: string; dot: string; bar: string; text: string }> = {
  left: { label: "Left", dot: "bg-blue-700", bar: "bg-blue-700", text: "text-blue-700" },
  lean_left: { label: "Lean Left", dot: "bg-blue-400", bar: "bg-blue-400", text: "text-blue-500" },
  center: { label: "Center", dot: "bg-stone-400", bar: "bg-stone-400", text: "text-stone-500" },
  lean_right: { label: "Lean Right", dot: "bg-red-400", bar: "bg-red-400", text: "text-red-500" },
  right: { label: "Right", dot: "bg-red-700", bar: "bg-red-700", text: "text-red-700" },
};

const ORDER: Bias[] = ["left", "lean_left", "center", "lean_right", "right"];

function timeAgo(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

function pct(counts: Record<Bias, number>) {
  const left = counts.left + counts.lean_left;
  const center = counts.center;
  const right = counts.right + counts.lean_right;
  const rated = left + center + right || 1;
  return {
    left: Math.round((left / rated) * 100),
    center: Math.round((center / rated) * 100),
    right: Math.round((right / rated) * 100),
  };
}

function BiasBar({ counts, height = "h-2" }: { counts: Record<Bias, number>; height?: string }) {
  const total = ORDER.reduce((s, b) => s + counts[b], 0) || 1;
  return (
    <div className={`flex w-full overflow-hidden rounded-full ${height} bg-stone-200 dark:bg-stone-700`}>
      {ORDER.filter((b) => counts[b] > 0).map((b) => (
        <div key={b} className={BIAS_META[b].bar} style={{ width: `${(counts[b] / total) * 100}%` }} />
      ))}
    </div>
  );
}

function BlindspotBadge({ side }: { side: "left" | "right" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        side === "left"
          ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-400/30"
          : "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-500/15 dark:text-red-300 dark:ring-red-400/30"
      }`}
    >
      <svg viewBox="0 0 16 16" className="h-3 w-3 fill-current"><path d="M8 3C4.5 3 1.9 5.9 1 8c.9 2.1 3.5 5 7 5s6.1-2.9 7-5c-.9-2.1-3.5-5-7-5Zm0 8a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z"/></svg>
      Blindspot for the {side}
    </span>
  );
}

function CoveragePills({ counts }: { counts: Record<Bias, number> }) {
  const p = pct(counts);
  return (
    <div className="flex items-center gap-2 text-[11px] font-medium tabular-nums">
      <span className="text-blue-600 dark:text-blue-400">{p.left}% Left</span>
      <span className="text-stone-500 dark:text-stone-400">{p.center}% Center</span>
      <span className="text-red-600 dark:text-red-400">{p.right}% Right</span>
    </div>
  );
}

function StoryCard({ story, onOpen }: { story: Story; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group flex w-full flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-stone-300 hover:shadow-md dark:border-stone-700 dark:bg-stone-900 dark:shadow-black/20 dark:hover:border-stone-600"
    >
      <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
        <span className="font-semibold text-stone-700 dark:text-stone-200">{story.total} source{story.total === 1 ? "" : "s"}</span>
        <span>·</span>
        <span>{timeAgo(story.updated)}</span>
        {story.blindspot && (
          <span className="ml-auto"><BlindspotBadge side={story.blindspot} /></span>
        )}
      </div>
      <h3 className="font-serif text-lg font-semibold leading-snug text-stone-900 group-hover:underline decoration-stone-300 underline-offset-4 dark:text-stone-50 dark:decoration-stone-600">
        {story.title}
      </h3>
      {story.summary && <p className="line-clamp-2 text-sm leading-relaxed text-stone-500 dark:text-stone-400">{story.summary}</p>}
      <div className="mt-auto flex flex-col gap-1.5 pt-1">
        <BiasBar counts={story.counts} />
        <CoveragePills counts={story.counts} />
      </div>
    </button>
  );
}

function StoryModal({ story, onClose }: { story: Story; onClose: () => void }) {
  const [tab, setTab] = useState<"all" | "left" | "center" | "right">("all");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const groups: { key: "left" | "center" | "right"; biases: Bias[] }[] = [
    { key: "left", biases: ["left", "lean_left"] },
    { key: "center", biases: ["center"] },
    { key: "right", biases: ["lean_right", "right"] },
  ];
  const visible = groups.filter((g) => tab === "all" || tab === g.key);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-stone-900/50 p-4 backdrop-blur-sm sm:p-8 dark:bg-black/70" onClick={onClose}>
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl dark:bg-stone-900 dark:ring-1 dark:ring-stone-700" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 rounded-t-2xl border-b border-stone-200 bg-white/95 p-5 backdrop-blur sm:p-6 dark:border-stone-700 dark:bg-stone-900/95">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                <span className="font-semibold text-stone-700 dark:text-stone-200">{story.total} sources</span>
                <span>·</span>
                <span>Updated {timeAgo(story.updated)}</span>
                {story.blindspot && <BlindspotBadge side={story.blindspot} />}
              </div>
              <h2 className="font-serif text-xl font-bold leading-snug text-stone-900 sm:text-2xl dark:text-stone-50">{story.title}</h2>
            </div>
            <button onClick={onClose} className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800 dark:hover:text-stone-200" aria-label="Close">
              <svg viewBox="0 0 20 20" className="h-5 w-5 fill-current"><path d="M6.3 5 10 8.6 13.7 5 15 6.3 11.4 10l3.6 3.7-1.3 1.3-3.7-3.6-3.7 3.6L5 13.7 8.6 10 5 6.3 6.3 5Z"/></svg>
            </button>
          </div>
          <div className="mt-4 flex flex-col gap-1.5">
            <BiasBar counts={story.counts} height="h-2.5" />
            <CoveragePills counts={story.counts} />
          </div>
          <div className="mt-4 flex gap-1 rounded-xl bg-stone-100 p-1 text-sm font-medium dark:bg-stone-800">
            {(["all", "left", "center", "right"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 rounded-lg px-3 py-1.5 capitalize transition ${tab === t ? "bg-white text-stone-900 shadow-sm dark:bg-stone-700 dark:text-stone-50" : "text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-100"}`}
              >
                {t === "all" ? "All coverage" : t}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-6 p-5 sm:p-6" style={{ gridTemplateColumns: `repeat(${visible.length}, minmax(0, 1fr))` }}>
          {visible.map((g) => {
            const arts = story.articles.filter((a) => g.biases.includes(a.bias));
            return (
              <div key={g.key} className="min-w-0">
                <div className={`mb-3 border-b-2 pb-1 text-xs font-bold uppercase tracking-widest ${g.key === "left" ? "border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300" : g.key === "right" ? "border-red-600 text-red-700 dark:border-red-400 dark:text-red-300" : "border-stone-400 text-stone-500 dark:border-stone-500 dark:text-stone-400"}`}>
                  {g.key} · {arts.length}
                </div>
                {arts.length === 0 ? (
                  <p className="text-sm italic text-stone-400 dark:text-stone-500">No coverage from the {g.key} in this story’s sources.</p>
                ) : (
                  <ul className="space-y-4">
                    {arts.map((a) => (
                      <li key={a.link}>
                        <a href={a.link} target="_blank" rel="noopener noreferrer" className="group block">
                          <div className="mb-1 flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-stone-400">
                            <span className={`h-2 w-2 rounded-full ${BIAS_META[a.bias].dot}`} />
                            <span className="font-semibold text-stone-700 dark:text-stone-200">{a.source}</span>
                            <span>· {timeAgo(a.published)}</span>
                          </div>
                          <div className="text-sm font-medium leading-snug text-stone-800 group-hover:underline decoration-stone-300 underline-offset-2 dark:text-stone-100 dark:decoration-stone-600">
                            {a.title}
                          </div>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

type View = "top" | "blindspots" | "all";

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  }, [dark]);

  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => {
      if (!localStorage.getItem("cg-theme")) setDark(e.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const toggle = () => {
    setDark((d) => {
      localStorage.setItem("cg-theme", d ? "light" : "dark");
      return !d;
    });
  };

  return { dark, toggle };
}

function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 transition hover:border-stone-300 hover:text-stone-800 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300 dark:hover:border-stone-500 dark:hover:text-stone-100"
    >
      {dark ? (
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current"><path d="M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m11.32 0 1.41 1.41M4.93 4.93l1.41 1.41" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none"/><circle cx="12" cy="12" r="4" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current"><path d="M21 13.2A9 9 0 1 1 10.8 3a7 7 0 0 0 10.2 10.2Z" /></svg>
      )}
    </button>
  );
}

export default function App() {
  const [data, setData] = useState<ApiData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("top");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(() => new URLSearchParams(location.hash.slice(1)).get("story"));
  const [limit, setLimit] = useState(30);

  useEffect(() => {
    document.title = "Common Ground — every side of the story";
    fetch(API_URL)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `HTTP ${r.status}`);
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    history.replaceState(null, "", openId ? `#story=${openId}` : location.pathname + location.search);
  }, [openId]);

  const stories = useMemo(() => {
    if (!data) return [];
    let list = data.stories;
    if (view === "top") list = list.filter((s) => s.total >= 3);
    if (view === "blindspots") list = list.filter((s) => s.blindspot);
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      list = list.filter(
        (s) => s.title.toLowerCase().includes(needle) || s.articles.some((a) => a.title.toLowerCase().includes(needle) || a.source.toLowerCase().includes(needle)),
      );
    }
    return list;
  }, [data, view, q]);

  const open = data?.stories.find((s) => s.id === openId) ?? null;
  const blindspotCount = data?.stories.filter((s) => s.blindspot).length ?? 0;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <header className="border-b border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 dark:bg-stone-800">
              <div className="flex gap-0.5">
                <span className="h-4 w-1 rounded-full bg-blue-400" />
                <span className="h-4 w-1 rounded-full bg-stone-300" />
                <span className="h-4 w-1 rounded-full bg-red-400" />
              </div>
            </div>
            <div>
              <div className="font-serif text-lg font-bold leading-none">Common Ground</div>
              <div className="text-[11px] text-stone-500 dark:text-stone-400">Every side of the story. Free, no account.</div>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search stories, sources…"
              className="w-44 rounded-full border border-stone-200 bg-stone-50 px-4 py-2 text-sm outline-none transition focus:w-64 focus:border-stone-400 focus:bg-white sm:w-64 sm:focus:w-80 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:placeholder:text-stone-500 dark:focus:border-stone-500"
            />
            <ThemeToggle />
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl items-center gap-1 px-4 pb-3 sm:px-6">
          {([
            ["top", "Top stories"],
            ["blindspots", `Blindspots${blindspotCount ? ` (${blindspotCount})` : ""}`],
            ["all", "All stories"],
          ] as [View, string][]).map(([v, label]) => (
            <button
              key={v}
              onClick={() => { setView(v); setLimit(30); }}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${view === v ? "bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900" : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"}`}
            >
              {label}
            </button>
          ))}
          {data && (
            <span className="ml-auto hidden text-xs text-stone-400 sm:block dark:text-stone-500">
              {data.articleCount.toLocaleString()} articles · {data.sourceCount} sources · updated {timeAgo(data.generatedAt)}
            </span>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {view === "blindspots" && (
          <div className="mb-6 rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-700 dark:bg-stone-900">
            <h2 className="font-serif text-lg font-bold">Blindspots</h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-stone-600 dark:text-stone-400">
              Stories heavily covered by one side of the political spectrum and barely covered by the other. If you only read
              sources from one side, these are the stories you’re likely missing.
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <strong>Couldn’t load stories:</strong> {error}. If this is a fresh install, run the “Fetch news” step once to
            populate the feed, then reload.
          </div>
        )}

        {!data && !error && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="h-48 animate-pulse rounded-2xl border border-stone-200 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
                <div className="mb-3 h-3 w-24 rounded bg-stone-100 dark:bg-stone-800" />
                <div className="mb-2 h-4 w-full rounded bg-stone-100 dark:bg-stone-800" />
                <div className="mb-6 h-4 w-2/3 rounded bg-stone-100 dark:bg-stone-800" />
                <div className="h-2 w-full rounded-full bg-stone-100 dark:bg-stone-800" />
              </div>
            ))}
          </div>
        )}

        {data && stories.length === 0 && (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-400">
            No stories match{q ? ` “${q}”` : ""} in this view.
          </div>
        )}

        <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {stories.slice(0, limit).map((s) => (
            <StoryCard key={s.id} story={s} onOpen={() => setOpenId(s.id)} />
          ))}
        </div>

        {stories.length > limit && (
          <div className="mt-8 flex justify-center">
            <button onClick={() => setLimit((l) => l + 30)} className="rounded-full border border-stone-300 bg-white px-6 py-2 text-sm font-medium text-stone-700 transition hover:border-stone-400 hover:shadow-sm dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:border-stone-500">
              Show more ({stories.length - limit} remaining)
            </button>
          </div>
        )}

        <footer className="mt-12 border-t border-stone-200 pt-6 pb-10 text-xs leading-relaxed text-stone-500 dark:border-stone-800 dark:text-stone-400">
          <p className="max-w-3xl">
            <strong className="text-stone-700 dark:text-stone-200">How bias ratings work:</strong> each outlet is rated Left, Lean Left, Center,
            Lean Right, or Right, following the general consensus of public media-bias charts. Ratings describe an outlet’s
            overall perspective, not the accuracy of any single article. Headlines link directly to the original publishers.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {ORDER.map((b) => (
              <span key={b} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${BIAS_META[b].dot}`} /> {BIAS_META[b].label}
              </span>
            ))}
          </div>
        </footer>
      </main>

      {open && <StoryModal story={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}
