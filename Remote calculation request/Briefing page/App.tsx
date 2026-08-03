import { useEffect, useMemo, useState } from "react";

type Event = {
  title: string;
  start: string | null;
  end: string | null;
  allDay: boolean;
  location: string | null;
  attendees: number;
  status: string | null;
  link: string | null;
};

type Item = {
  title: string;
  repo: string;
  number: number;
  url: string;
  updatedAt: string;
  createdAt: string;
  draft: boolean;
  comments: number;
};

type Data = {
  empty?: boolean;
  login?: string;
  today?: string;
  generatedAt?: string;
  events?: Event[];
  github?: { reviewRequested: Item[]; myPrs: Item[]; assigned: Item[] };
  briefing?: { headline: string; summary: string; priorities: string[] };
};

const fmtTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : "—";

const days = (iso: string) =>
  Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);

const ageLabel = (iso: string) => {
  const d = days(iso);
  return d === 0 ? "today" : `${d}d`;
};

function Rule({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-4 mb-6">
      <h2 className="font-mono text-[11px] tracking-[0.28em] uppercase text-amber-200/70 whitespace-nowrap">
        {label}
      </h2>
      <div className="h-px flex-1 bg-gradient-to-r from-amber-200/30 to-transparent" />
    </div>
  );
}

function ItemRow({ item, accent }: { item: Item; accent: string }) {
  const stale = days(item.updatedAt) >= 7;
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer"
      className="group block border-l-2 pl-4 py-3 transition-all hover:pl-6 hover:bg-white/[0.03]"
      style={{ borderColor: accent }}
    >
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[17px] leading-snug text-stone-100 group-hover:text-white">
          {item.title}
        </span>
        <span
          className={`font-mono text-[11px] shrink-0 ${stale ? "text-rose-300" : "text-stone-500"}`}
        >
          {ageLabel(item.updatedAt)}
        </span>
      </div>
      <div className="mt-1 font-mono text-[11px] text-stone-500 flex gap-3">
        <span>
          {item.repo}#{item.number}
        </span>
        {item.draft && <span className="text-stone-600">draft</span>}
        {item.comments > 0 && <span>{item.comments} comments</span>}
      </div>
    </a>
  );
}

function Section({
  label,
  items,
  accent,
  empty,
}: {
  label: string;
  items: Item[];
  accent: string;
  empty: string;
}) {
  return (
    <section className="mb-12">
      <Rule label={`${label} · ${items.length}`} />
      {items.length === 0 ? (
        <p className="font-mono text-xs text-stone-600 pl-4">{empty}</p>
      ) : (
        <div className="divide-y divide-white/5">
          {items.map((i) => (
            <ItemRow key={i.url} item={i} accent={accent} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const search = typeof window === "undefined" ? "" : window.location.search;

  const load = () =>
    fetch(`/briefing-data${search}`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setError(String(e)));

  useEffect(() => {
    load();
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await fetch(`/briefing-refresh${search}`, { method: "POST", credentials: "include" });
      const started = data?.generatedAt;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const res = await fetch(`/briefing-data${search}`, { credentials: "include" });
        if (!res.ok) continue;
        const next: Data = await res.json();
        if (next.generatedAt && next.generatedAt !== started) {
          setData(next);
          break;
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  const dateLine = useMemo(
    () =>
      new Date().toLocaleDateString([], {
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  return (
    <div className="min-h-screen bg-[#0d0b09] text-stone-200 antialiased selection:bg-amber-200/25">
      <style>{`
        body { font-family: 'JetBrains Mono', ui-monospace, monospace; }
        .serif { font-family: 'Instrument Serif', Georgia, serif; }
        .font-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
        .grain::before {
          content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 50;
          opacity: .35; mix-blend-mode: overlay;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='.5'/%3E%3C/svg%3E");
        }
      `}</style>
      <div className="grain" />

      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] opacity-60"
        style={{
          background:
            "radial-gradient(70% 100% at 20% 0%, rgba(217,164,65,.16), transparent 70%), radial-gradient(50% 90% at 90% 10%, rgba(120,90,200,.12), transparent 70%)",
        }}
      />

      <div className="relative mx-auto max-w-4xl px-6 pb-24 pt-14 md:px-10">
        <header className="mb-14 animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="flex items-end justify-between gap-6 border-b border-amber-200/20 pb-5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-amber-200/60">
                {dateLine}
              </p>
              <h1 className="serif mt-2 text-6xl leading-[0.92] tracking-tight text-amber-50 md:text-7xl">
                Morning
                <br />
                <span className="italic text-amber-200/90">Dispatch</span>
              </h1>
            </div>
            <button
              onClick={refresh}
              disabled={refreshing}
              className="mb-2 shrink-0 border border-amber-200/30 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-amber-100/80 transition-colors hover:border-amber-200/70 hover:bg-amber-200/10 disabled:opacity-40"
            >
              {refreshing ? "brewing…" : "refresh"}
            </button>
          </div>
          {data?.generatedAt && (
            <p className="mt-3 font-mono text-[10px] text-stone-600">
              built {new Date(data.generatedAt).toLocaleString()} · {data.login}
            </p>
          )}
        </header>

        {error && (
          <p className="border border-rose-400/30 bg-rose-500/5 p-4 font-mono text-xs text-rose-200">
            Couldn’t load the briefing: {error}
          </p>
        )}

        {!data && !error && (
          <p className="font-mono text-xs text-stone-600">loading the wire…</p>
        )}

        {data?.empty && (
          <p className="font-mono text-xs text-stone-500">
            No briefing yet — press refresh.
          </p>
        )}

        {data?.briefing && (
          <section className="mb-16 animate-in fade-in slide-in-from-bottom-6 duration-700">
            <p className="serif text-3xl leading-tight text-amber-50 md:text-4xl">
              {data.briefing.headline}
            </p>
            <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-stone-300/90">
              {data.briefing.summary}
            </p>
            <ol className="mt-7 space-y-2">
              {data.briefing.priorities.map((p, i) => (
                <li key={i} className="flex gap-4 text-[15px] text-stone-200">
                  <span className="serif w-7 shrink-0 text-2xl leading-none text-amber-200/70">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="pt-1">{p}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {data?.events && (
          <section className="mb-14">
            <Rule label={`Today · ${data.events.length} on the calendar`} />
            {data.events.length === 0 ? (
              <p className="font-mono text-xs text-stone-600 pl-4">
                Nothing booked. Guard it.
              </p>
            ) : (
              <div className="space-y-1">
                {data.events.map((e, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[86px_1fr] items-baseline gap-4 border-b border-white/5 py-3"
                  >
                    <span className="font-mono text-[11px] text-amber-200/80">
                      {e.allDay ? "all day" : fmtTime(e.start)}
                    </span>
                    <div>
                      <span className="text-[17px] text-stone-100">{e.title}</span>
                      <div className="mt-1 flex flex-wrap gap-3 font-mono text-[11px] text-stone-500">
                        {!e.allDay && <span>until {fmtTime(e.end)}</span>}
                        {e.attendees > 0 && <span>{e.attendees} people</span>}
                        {e.location && <span className="truncate">{e.location}</span>}
                        {e.status === "needsAction" && (
                          <span className="text-amber-300/80">unanswered</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {data?.github && (
          <>
            <Section
              label="Waiting on your review"
              items={data.github.reviewRequested}
              accent="rgb(217 164 65 / 0.8)"
              empty="Inbox zero on reviews."
            />
            <Section
              label="Your open pull requests"
              items={data.github.myPrs}
              accent="rgb(120 160 220 / 0.7)"
              empty="Nothing of yours in flight."
            />
            <Section
              label="Issues assigned to you"
              items={data.github.assigned}
              accent="rgb(200 120 140 / 0.7)"
              empty="No open issues assigned."
            />
          </>
        )}
      </div>
    </div>
  );
}
