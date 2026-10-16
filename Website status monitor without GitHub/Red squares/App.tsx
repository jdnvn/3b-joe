import { useEffect, useMemo, useState } from "react";

type Day = {
  date: string;
  hours: number;
  incidents: number;
  worstImpact: "minor" | "major" | "critical";
  names: { name: string; impact: string; hours: number; url: string | null }[];
};

type Data = {
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  totalHours: number;
  daysWithIncidents: number;
  worstDay: { date: string; hours: number } | null;
  days: Day[];
};

const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const SHADES = ["bg-gray-100", "bg-red-200", "bg-red-400", "bg-red-600", "bg-red-800"];

function parse(date: string) {
  return new Date(`${date}T00:00:00Z`);
}

function pretty(date: string) {
  const d = parse(date);
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function duration(hours: number) {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h.toLocaleString("en-US")}h` : `${h.toLocaleString("en-US")}h ${m}m`;
}

function level(hours: number) {
  if (hours <= 0) return 0;
  if (hours < 0.5) return 1;
  if (hours < 2) return 2;
  if (hours < 6) return 3;
  return 4;
}

export default function App() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hovered, setHovered] = useState<Day | null>(null);
  const [pinned, setPinned] = useState<Day | null>(null);

  useEffect(() => {
    const branch = new URLSearchParams(window.location.search).get("branch");
    const url = branch ? `/red-squares-data?branch=${encodeURIComponent(branch)}` : "/red-squares-data";
    let cancelled = false;
    fetch(url)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
        return body as Data;
      })
      .then((d) => !cancelled && setData(d))
      .catch((e) => !cancelled && setError(String(e.message ?? e)));
    return () => {
      cancelled = true;
    };
  }, []);

  const weeks = useMemo(() => {
    if (!data) return null;
    const byDate = new Map(data.days.map((d) => [d.date, d]));
    const end = parse(data.windowEnd);
    const start = new Date(end.getTime() - 363 * DAY_MS);
    start.setUTCDate(start.getUTCDate() - start.getUTCDay());

    const result: (Day | null)[][] = [];
    for (let t = start.getTime(); t <= end.getTime(); t += 7 * DAY_MS) {
      const week: (Day | null)[] = [];
      for (let i = 0; i < 7; i++) {
        const cursor = new Date(t + i * DAY_MS);
        const key = cursor.toISOString().slice(0, 10);
        week.push(
          cursor > end ? null : (byDate.get(key) ?? { date: key, hours: 0, incidents: 0, worstImpact: "minor", names: [] }),
        );
      }
      result.push(week);
    }
    return result;
  }, [data]);

  const selected = pinned ?? hovered;

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <title>Red Squares — GitHub outage graph</title>
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="text-2xl font-semibold">Red Squares</h1>
        <p className="mt-2 text-sm text-gray-600">
          Each red square is a day GitHub had an incident. The darker the square, the longer it stayed broken.
        </p>

        {error && <p className="mt-8 text-sm text-red-700">Couldn’t load outage data: {error}</p>}
        {!data && !error && <p className="mt-8 text-sm text-gray-500">Loading…</p>}

        {data && weeks && (
          <>
            <p className="mt-8 text-base">
              <span className="font-semibold">{duration(data.totalHours)}</span> of GitHub incidents in the last year, across{" "}
              {data.daysWithIncidents} days.
              {data.worstDay && ` Worst day: ${pretty(data.worstDay.date)} (${duration(data.worstDay.hours)}).`}
            </p>

            <div className="mt-6 overflow-x-auto" onMouseLeave={() => setHovered(null)}>
              <div className="flex gap-[3px]">
                {weeks.map((week, i) => (
                  <div key={i} className="flex flex-col gap-[3px]">
                    {week.map((day, j) =>
                      day ? (
                        <button
                          key={day.date}
                          type="button"
                          aria-label={`${day.date} — ${duration(day.hours)}`}
                          title={`${day.date} — ${duration(day.hours)}`}
                          onMouseEnter={() => setHovered(day)}
                          onClick={() => setPinned(pinned?.date === day.date ? null : day)}
                          className={`h-3 w-3 rounded-sm ${SHADES[level(day.hours)]} ${
                            pinned?.date === day.date ? "ring-2 ring-gray-900 ring-offset-1" : ""
                          }`}
                        />
                      ) : (
                        <div key={j} className="h-3 w-3" />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-gray-500">
              <span>Less</span>
              {SHADES.map((shade, i) => (
                <span key={i} className={`h-3 w-3 rounded-sm ${shade}`} />
              ))}
              <span>More</span>
            </div>

            <div className="mt-8 min-h-32 border-t border-gray-200 pt-4">
              {selected ? (
                <>
                  <p className="text-sm font-medium">
                    {pretty(selected.date)}
                    {pinned && (
                      <button type="button" onClick={() => setPinned(null)} className="ml-3 text-xs font-normal underline">
                        clear
                      </button>
                    )}
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    {selected.hours > 0
                      ? `${duration(selected.hours)} · ${selected.incidents} incident${selected.incidents === 1 ? "" : "s"}`
                      : "No incidents."}
                  </p>
                  <ul className="mt-2 space-y-1 text-sm text-gray-600">
                    {selected.names.map((n, i) => (
                      <li key={i}>
                        {n.url ? (
                          <a href={n.url} target="_blank" rel="noreferrer" className="underline">
                            {n.name}
                          </a>
                        ) : (
                          n.name
                        )}{" "}
                        <span className="text-gray-400">
                          ({n.impact}, {duration(n.hours)} total)
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-gray-500">Hover a square to preview a day, or click it to keep it open.</p>
              )}
            </div>

            <p className="mt-8 text-xs text-gray-500">
              Data from{" "}
              <a href="https://www.githubstatus.com" target="_blank" rel="noreferrer" className="underline">
                githubstatus.com
              </a>{" "}
              incident history, aggregated per UTC day. Maintenance and unrated incidents excluded; ongoing incidents count up to{" "}
              {new Date(data.generatedAt).toUTCString()}.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
