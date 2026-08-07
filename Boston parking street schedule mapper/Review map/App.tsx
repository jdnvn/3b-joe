import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type Map as MapLibreMap, type Marker } from "maplibre-gl";
import { describeDays, formatTime, type Schedule } from "./sweep";

const SUBDOMAINS = ["a", "b", "c", "d"];
const CARTO = SUBDOMAINS.map((s) => `https://${s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png`);
const CARTO_LABELS = SUBDOMAINS.map((s) => `https://${s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png`);

const ISSUES = ["unstationed block", "street length unconfirmed", "side unknown"] as const;
type Issue = (typeof ISSUES)[number];

const ISSUE_COLOURS: Record<Issue, string> = {
  "unstationed block": "#a855f7",
  "street length unconfirmed": "#f97316",
  "side unknown": "#f43f5e",
};

const ISSUE_LABELS: Record<Issue, string> = {
  "unstationed block": "Whole street",
  "street length unconfirmed": "Unconfirmed length",
  "side unknown": "Side unknown",
};

type Item = {
  objectId: number;
  scheduleIndex: number;
  street: string | null;
  suburb: string | null;
  side: string | null;
  block: string;
  confidence: string;
  reason: string;
  issue: Issue;
  midpoint: [number, number];
};

type ProblemStreet = {
  street: string;
  schedules: number;
  placed?: number;
  chains?: number;
  measuredFeet?: number;
  declaredFeet?: number;
  issue: string;
};

function dataUrl(): string {
  const branch = (window as any).__BRANCH_ID__ || "";
  return branch ? `/sweep-review-data?branch=${encodeURIComponent(branch)}` : "/sweep-review-data";
}

const style: any = {
  version: 8,
  sources: {
    base: { type: "raster", tiles: CARTO, tileSize: 256, maxzoom: 20 },
    labels: { type: "raster", tiles: CARTO_LABELS, tileSize: 256, maxzoom: 20 },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#0a0d12" } },
    { id: "base", type: "raster", source: "base", paint: { "raster-opacity": 0.8 } },
    { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.5 } },
  ],
};

function decodeSchedule(row: any[]): Schedule {
  return {
    street: row[0], hood: row[1], side: row[2], from: row[3], to: row[4],
    start: row[5], end: row[6], days: row[7], weeks: row[8],
    everyDay: (row[9] & 1) !== 0, yearRound: (row[9] & 2) !== 0, oneWay: (row[9] & 4) !== 0,
  };
}

export default function App() {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [meta, setMeta] = useState<any>(null);
  const [problemStreets, setProblemStreets] = useState<ProblemStreet[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Item | null>(null);
  const [filter, setFilter] = useState<"all" | Issue>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const instance = new maplibregl.Map({
      container: container.current!,
      style,
      center: [-71.0785, 42.3455],
      zoom: 12.5,
      attributionControl: { compact: true },
      dragRotate: false,
    });
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(dataUrl())
      .then((response) => {
        if (!response.ok) throw new Error(`Review data request failed with ${response.status}`);
        return response.json();
      })
      .then((payload) => {
        if (cancelled) return;
        setSchedules(payload.schedules.map(decodeSchedule));
        setItems(payload.items);
        setMeta(payload.meta);
        setProblemStreets(payload.problemStreets ?? []);
        setStatus("ready");
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (filter === "all" || item.issue === filter) &&
        (!needle ||
          (item.street ?? "").toLowerCase().includes(needle) ||
          (item.suburb ?? "").toLowerCase().includes(needle)),
    );
  }, [items, filter, query]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || status !== "ready") return;
    const features = visible.slice(0, 4000).map((item) => ({
      type: "Feature",
      properties: { issue: item.issue },
      geometry: { type: "Point", coordinates: item.midpoint },
    }));
    const data: any = { type: "FeatureCollection", features };

    function apply() {
      if (instance.getSource("review")) {
        (instance.getSource("review") as any).setData(data);
        return;
      }
      instance.addSource("review", { type: "geojson", data });
      instance.addLayer({
        id: "review-points",
        type: "circle",
        source: "review",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 15, 5, 18, 9],
          "circle-color": [
            "match", ["get", "issue"],
            ...ISSUES.flatMap((issue) => [issue, ISSUE_COLOURS[issue]]),
            "#94a3b8",
          ],
          "circle-opacity": 0.85,
          "circle-stroke-width": 0.5,
          "circle-stroke-color": "#0a0d12",
        },
      });
    }

    if (instance.isStyleLoaded()) apply();
    else instance.once("load", apply);
  }, [visible, status]);

  function select(item: Item) {
    setSelected(item);
    const instance = map.current;
    if (!instance) return;
    instance.flyTo({ center: item.midpoint, zoom: 17, duration: 800 });
    if (marker.current) marker.current.setLngLat(item.midpoint);
    else marker.current = new maplibregl.Marker({ color: "#f8fafc" }).setLngLat(item.midpoint).addTo(instance);
  }

  const counts = useMemo(() => {
    const tally = { "unstationed block": 0, "street length unconfirmed": 0, "side unknown": 0 } as Record<Issue, number>;
    for (const item of items) if (item.issue in tally) tally[item.issue]++;
    return tally;
  }, [items]);

  const schedule = selected ? schedules[selected.scheduleIndex] : null;

  return (
    <>
      <title>Sweep review — blocks worth checking</title>
      <div className="flex h-dvh flex-col bg-[#0a0d12] text-slate-200 lg:flex-row">
        <aside className="flex min-h-0 w-full flex-col border-b border-white/10 lg:w-[420px] lg:border-r lg:border-b-0">
          <header className="border-b border-white/10 p-4">
            <h1 className="font-serif text-2xl leading-none text-slate-50">Sweep review</h1>
            <p className="mt-1 text-[11px] tracking-[0.14em] text-slate-500 uppercase">
              Blocks the matcher couldn't fully confirm
            </p>
            {meta && (
              <p className="mt-3 text-xs text-slate-400">
                {meta.segments.toLocaleString()} blocks mapped, {(meta.confidence?.high ?? 0).toLocaleString()} of
                them cut exactly. {items.length.toLocaleString()} listed here.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(["all", ...ISSUES] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => setFilter(option)}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                    filter === option
                      ? "bg-slate-100 text-slate-900"
                      : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
                  }`}
                >
                  {option === "all"
                    ? "All"
                    : `${ISSUE_LABELS[option]} (${counts[option].toLocaleString()})`}
                </button>
              ))}
            </div>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by street or neighbourhood"
              className="mt-3 w-full rounded border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-white/30"
            />
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {status === "loading" && <p className="p-4 text-xs text-slate-500">Loading review queue…</p>}
            {status === "error" && <p className="p-4 text-xs text-rose-400">{error}</p>}
            {status === "ready" && visible.length === 0 && (
              <p className="p-4 text-xs text-slate-500">Nothing matches that filter.</p>
            )}
            <ul className="divide-y divide-white/5">
              {visible.slice(0, 600).map((item) => (
                <li key={item.objectId}>
                  <button
                    onClick={() => select(item)}
                    className={`w-full px-4 py-2.5 text-left transition hover:bg-white/5 ${
                      selected?.objectId === item.objectId ? "bg-white/10" : ""
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-100">{item.street}</span>
                      <span
                        className="shrink-0 text-[10px] font-semibold tracking-wide uppercase"
                        style={{ color: ISSUE_COLOURS[item.issue] ?? "#94a3b8" }}
                      >
                        {ISSUE_LABELS[item.issue] ?? item.issue}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.suburb} · {item.side} side{item.block ? ` · ${item.block}` : ""}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
            {visible.length > 600 && (
              <p className="p-4 text-[11px] text-slate-600">
                Showing the first 600 of {visible.length.toLocaleString()}. Narrow the filter to see more.
              </p>
            )}
            {problemStreets.length > 0 && (
              <div className="border-t border-white/10 p-4">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                  Streets to look at ({problemStreets.length})
                </p>
                <ul className="mt-2 space-y-1.5">
                  {problemStreets.slice(0, 40).map((street) => (
                    <li key={street.street} className="text-[11px] leading-relaxed text-slate-400">
                      <span className="text-slate-200">{street.street}</span> — {street.issue}
                      {street.measuredFeet != null && street.declaredFeet != null && (
                        <span className="text-slate-600">
                          {" "}
                          ({street.declaredFeet.toLocaleString()} ft scheduled vs{" "}
                          {street.measuredFeet.toLocaleString()} ft measured)
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>

        <main className="relative min-h-0 flex-1">
          {/* Positioned inline deliberately: MapLibre adds .maplibregl-map to this element, and that
              rule sets position:relative, which would collapse an equal-specificity utility class. */}
          <div ref={container} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
          {selected && (
            <div className="absolute inset-x-0 bottom-0 z-10 p-4">
              <div className="rounded-lg border border-white/10 bg-[#0d1117]/95 p-4 shadow-2xl backdrop-blur-md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-xl leading-tight text-slate-50">{selected.street}</h2>
                    <p className="text-[11px] tracking-[0.12em] text-slate-500 uppercase">
                      {selected.suburb} · {selected.side} side · block #{selected.objectId}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelected(null)}
                    className="rounded p-1 text-slate-500 transition hover:text-slate-200"
                    aria-label="Close"
                  >
                    ✕
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Why it's here: <span className="text-slate-200">{selected.reason}</span>
                </p>
                {schedule && (
                  <div className="mt-3 rounded-md border border-white/10 bg-white/[0.02] p-3">
                    <p className="text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
                      Schedule shown on the map
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-100">
                      {describeDays(schedule)} · {formatTime(schedule.start)}–{formatTime(schedule.end)}
                    </p>
                    {schedule.from && (
                      <p className="text-xs text-slate-400">
                        {schedule.from} → {schedule.to}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-slate-500">
                      {schedule.yearRound ? "Year round" : "April – November"}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </>
  );
}
