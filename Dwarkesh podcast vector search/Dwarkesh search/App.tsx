import { useEffect, useRef, useState } from "react";

type Result = {
  score: number;
  text: string;
  speaker: string;
  chapter: string;
  timestamp: string;
  seconds: number;
  watch: string | null;
  episode: { slug: string; title: string; date: string; url: string };
};

type Episode = { slug: string; title: string; date: string; chunks: number };

type Payload = {
  query: string;
  passages: number;
  episodes_searched?: number;
  episodes?: Episode[];
  results: Result[];
};

const SUGGESTIONS = [
  "what breaks the scaling hypothesis",
  "continual learning and the data wall",
  "why empires collapse",
  "how much of progress is luck",
  "taste and aesthetics in research",
];

function api(path: string) {
  const branch = new URLSearchParams(location.search).get("branch");
  return branch ? `${path}${path.includes("?") ? "&" : "?"}branch=${encodeURIComponent(branch)}` : path;
}

function year(date: string) {
  return new Date(date).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function shortTitle(title: string) {
  return title.split(/\s+[–—]\s+/)[0];
}

export default function App() {
  const initial = new URLSearchParams(location.search).get("q") ?? "";
  const [query, setQuery] = useState(initial);
  const [submitted, setSubmitted] = useState(initial);
  const [episode, setEpisode] = useState<string | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [index, setIndex] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(api("/dwarkesh-search"))
      .then((response) => response.json())
      .then(setIndex)
      .catch(() => setError("Could not reach the index."));
  }, []);

  useEffect(() => {
    if (!submitted) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ q: submitted, limit: "15" });
    if (episode) params.set("episode", episode);
    fetch(api(`/dwarkesh-search?${params}`), { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((payload: Payload) => setData(payload))
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setError(`Search failed (${cause.message ?? cause}).`);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [submitted, episode]);

  useEffect(() => {
    const url = new URL(location.href);
    if (submitted) url.searchParams.set("q", submitted);
    else url.searchParams.delete("q");
    history.replaceState(null, "", url);
  }, [submitted]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "/" && document.activeElement !== input.current) {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const episodes = index?.episodes ?? [];
  const passages = index?.passages ?? 0;

  return (
    <div className="min-h-screen bg-[#f6f1e7] text-[#1b1a17] antialiased selection:bg-[#c2410c] selection:text-[#f6f1e7]">
      <title>Dwarkesh Podcast — transcript search</title>
      <div className="pointer-events-none fixed inset-0 opacity-[0.35] mix-blend-multiply [background-image:radial-gradient(#00000012_1px,transparent_1px)] [background-size:4px_4px]" />

      <header className="relative border-b border-[#1b1a17]/15">
        <div className="mx-auto max-w-5xl px-6 pt-14 pb-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-[#8a6a3b]">
            Semantic archive · {episodes.length} episodes · {passages.toLocaleString()} passages
          </p>
          <h1 className="mt-4 font-serif text-6xl leading-[0.92] tracking-tight sm:text-7xl">
            Dwarkesh
            <span className="block italic text-[#9a3412]">transcript search</span>
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-[#3f3a32]">
            Search every published transcript by meaning, not keywords. Ask in your own words and land on the exact
            passage, with a link into the episode at that chapter.
          </p>

          <form
            className="mt-9"
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(query.trim());
            }}
          >
            <div className="flex items-stretch border-b-2 border-[#1b1a17] focus-within:border-[#9a3412]">
              <input
                ref={input}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. why does compute get more expensive as models get smarter"
                className="w-full bg-transparent py-3 pr-4 font-serif text-xl outline-none placeholder:text-[#1b1a17]/35"
                aria-label="Search transcripts"
              />
              <button
                type="submit"
                className="shrink-0 self-center bg-[#1b1a17] px-5 py-2 font-mono text-[11px] uppercase tracking-[0.25em] text-[#f6f1e7] transition hover:bg-[#9a3412]"
              >
                Search
              </button>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[11px] text-[#6b6357]">
            <span className="uppercase tracking-[0.25em]">Try</span>
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                onClick={() => {
                  setQuery(suggestion);
                  setSubmitted(suggestion);
                }}
                className="border border-[#1b1a17]/20 px-2 py-1 transition hover:border-[#9a3412] hover:text-[#9a3412]"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-5xl px-6 py-10">
        {error && (
          <p className="border border-[#9a3412]/40 bg-[#9a3412]/8 px-4 py-3 font-mono text-xs text-[#9a3412]">{error}</p>
        )}

        {submitted && (
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3 border-b border-[#1b1a17]/15 pb-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-[#6b6357]">
              {loading
                ? "Embedding query…"
                : data
                  ? `${data.results.length} passages · searched ${data.passages.toLocaleString()} across ${data.episodes_searched ?? 0} ${episode ? "episode" : "episodes"}`
                  : ""}
            </p>
            {episode && (
              <button
                onClick={() => setEpisode(null)}
                className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9a3412] underline decoration-dotted"
              >
                Clear episode filter
              </button>
            )}
          </div>
        )}

        {!submitted && (
          <section>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-[#8a6a3b]">Indexed</h2>
            <ul className="mt-5 grid gap-x-10 gap-y-1 sm:grid-cols-2">
              {episodes.map((item) => (
                <li key={item.slug} className="flex items-baseline gap-3 border-b border-dotted border-[#1b1a17]/20 py-2">
                  <span className="font-mono text-[10px] text-[#8a6a3b] tabular-nums">{year(item.date)}</span>
                  <a
                    href={`https://www.dwarkesh.com/p/${item.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 font-serif text-[17px] leading-snug hover:text-[#9a3412]"
                  >
                    {shortTitle(item.title)}
                  </a>
                  <span className="font-mono text-[10px] text-[#6b6357] tabular-nums">{item.chunks}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ol className="space-y-10">
          {data?.results.map((result, position) => (
            <li key={`${result.episode.slug}-${position}`} className="group grid gap-4 sm:grid-cols-[9rem_1fr]">
              <div className="font-mono text-[11px] leading-relaxed text-[#6b6357]">
                <div className="text-[#9a3412]">{String(position + 1).padStart(2, "0")}</div>
                <div className="mt-2 tabular-nums">{Math.round(result.score * 100)}% match</div>
                <div className="mt-1 h-[3px] w-full bg-[#1b1a17]/10">
                  <div className="h-full bg-[#9a3412]" style={{ width: `${Math.min(result.score * 130, 100)}%` }} />
                </div>
                <div className="mt-3 uppercase tracking-[0.2em]">{year(result.episode.date)}</div>
              </div>

              <article>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <button
                    onClick={() => setEpisode(result.episode.slug)}
                    className="text-left font-serif text-xl leading-snug hover:text-[#9a3412]"
                    title="Search only this episode"
                  >
                    {shortTitle(result.episode.title)}
                  </button>
                  {result.chapter && (
                    <span className="font-mono text-[11px] text-[#8a6a3b]">
                      ▸ {result.chapter} {result.seconds > 0 && `· ${result.timestamp}`}
                    </span>
                  )}
                </div>

                <p className="mt-3 whitespace-pre-line font-serif text-[17px] leading-[1.7] text-[#2c2925]">
                  {result.text}
                </p>

                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] uppercase tracking-[0.18em]">
                  <a href={result.episode.url} target="_blank" rel="noreferrer" className="text-[#1b1a17] underline decoration-dotted hover:text-[#9a3412]">
                    Read transcript
                  </a>
                  {result.watch && (
                    <a href={result.watch} target="_blank" rel="noreferrer" className="text-[#1b1a17] underline decoration-dotted hover:text-[#9a3412]">
                      Watch at {result.timestamp}
                    </a>
                  )}
                  <button
                    onClick={() => setEpisode(result.episode.slug)}
                    className="text-[#6b6357] underline decoration-dotted hover:text-[#9a3412]"
                  >
                    More from this episode
                  </button>
                </div>
              </article>
            </li>
          ))}
        </ol>

        {submitted && !loading && data && data.results.length === 0 && (
          <p className="font-serif text-lg text-[#6b6357]">Nothing matched. Try phrasing it as an idea rather than a name.</p>
        )}
      </main>

      <footer className="relative border-t border-[#1b1a17]/15">
        <div className="mx-auto max-w-5xl px-6 py-8 font-mono text-[11px] leading-relaxed text-[#6b6357]">
          Transcripts from dwarkesh.com · embeddings via text-embedding-3-small · press <kbd className="border border-[#1b1a17]/25 px-1">/</kbd> to search
        </div>
      </footer>
    </div>
  );
}
