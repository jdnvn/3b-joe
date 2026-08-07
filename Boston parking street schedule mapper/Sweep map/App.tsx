import { useEffect, useRef, useState } from "react";
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap, type Marker } from "maplibre-gl";
import {
  COLOR_EXPRESSION,
  LEGEND,
  decode,
  describeDays,
  formatCountdown,
  formatTime,
  formatWhen,
  hoursUntil,
  nextSweep,
  type Dataset,
  type Schedule,
} from "./sweep";

const BOSTON: [number, number] = [-71.0785, 42.3455];
const SUBDOMAINS = ["a", "b", "c", "d"];
const CARTO = SUBDOMAINS.map((s) => `https://${s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png`);
const CARTO_LABELS = SUBDOMAINS.map((s) => `https://${s}.basemaps.cartocdn.com/dark_only_labels/{z}/{x}/{y}.png`);

function dataUrl(): string {
  const branch = (window as any).__BRANCH_ID__ || "";
  return branch ? `/sweep-data?branch=${encodeURIComponent(branch)}` : "/sweep-data";
}

const style: any = {
  version: 8,
  sources: {
    base: {
      type: "raster",
      tiles: CARTO,
      tileSize: 256,
      maxzoom: 20,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    },
    labels: { type: "raster", tiles: CARTO_LABELS, tileSize: 256, maxzoom: 20 },
  },
  layers: [
    { id: "bg", type: "background", paint: { "background-color": "#0a0d12" } },
    { id: "base", type: "raster", source: "base", paint: { "raster-opacity": 0.85, "raster-saturation": -0.3 } },
  ],
};

type Selection = { schedule: Schedule; occurrence: ReturnType<typeof nextSweep> };

export default function App() {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const data = useRef<Dataset | null>(null);
  const marker = useRef<Marker | null>(null);
  const features = useRef<any[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [locating, setLocating] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let hasWebGL = false;
    try {
      const test = document.createElement("canvas");
      hasWebGL = Boolean(test.getContext("webgl2") ?? test.getContext("webgl"));
    } catch {
      hasWebGL = false;
    }
    if (!hasWebGL) {
      setError("This browser can't use WebGL, which the map needs in order to draw anything.");
      setStatus("error");
      return;
    }

    const instance = new maplibregl.Map({
      container: container.current!,
      style,
      center: BOSTON,
      zoom: 13.2,
      minZoom: 10,
      maxZoom: 19,
      attributionControl: { compact: true },
      dragRotate: false,
    });
    instance.touchZoomRotate.disableRotation();
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    map.current = instance;

    // MapLibre reports WebGL and tile trouble as events rather than exceptions, so without
    // this a failure shows up as a silently black canvas.
    instance.on("error", (event: any) => {
      const message = event?.error?.message ?? String(event?.error ?? "unknown map error");
      console.error("maplibre error:", message);
      setMapError((current) => current || message);
    });

    // A container that is momentarily zero-sized at construction leaves a 0x0 canvas.
    const resize = () => instance.resize();
    window.addEventListener("resize", resize);
    instance.once("load", resize);

    let cancelled = false;

    function styleReady() {
      // 'load' fires once. Fetching the dataset can outlast it, so check the state as well as
      // listening, otherwise this waits forever for an event that already happened.
      return new Promise<void>((resolve) => {
        if (instance.loaded() || instance.isStyleLoaded()) {
          resolve();
          return;
        }
        const done = () => resolve();
        instance.once("load", done);
        instance.once("idle", done);
      });
    }

    async function load() {
      const response = await fetch(dataUrl());
      if (!response.ok) throw new Error(`Data request failed with ${response.status}`);
      const dataset = decode(await response.json());
      if (cancelled) return;
      data.current = dataset;

      const now = new Date();
      const hoursBySchedule = dataset.schedules.map((s) => hoursUntil(s, now));
      features.current = dataset.lines.map((line, i) => ({
        type: "Feature",
        id: i,
        properties: { i, h: hoursBySchedule[dataset.scheduleOf[i]] },
        geometry: { type: "LineString", coordinates: line },
      }));

      await styleReady();
      if (cancelled) return;

      instance.addSource("sweep", {
        type: "geojson",
        data: { type: "FeatureCollection", features: features.current },
      });
      instance.addLayer({
        id: "sweep-hit",
        type: "line",
        source: "sweep",
        paint: { "line-color": "#000", "line-opacity": 0, "line-width": 16 },
      });
      instance.addLayer({
        id: "sweep-glow",
        type: "line",
        source: "sweep",
        paint: {
          "line-color": COLOR_EXPRESSION,
          "line-opacity": 0.18,
          "line-blur": 6,
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3, 16, 10, 19, 20],
        },
      });
      instance.addLayer({
        id: "sweep-line",
        type: "line",
        source: "sweep",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": COLOR_EXPRESSION,
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.8, 13, 1.6, 15, 3.2, 17, 5.5, 19, 9],
          "line-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.75, 14, 1],
        },
      });
      instance.addLayer({
        id: "sweep-selected",
        type: "line",
        source: "sweep",
        filter: ["==", ["get", "i"], -1],
        layout: { "line-cap": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3.5, 16, 7, 19, 13],
        },
      });
      instance.addLayer({ id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.55 } });

      instance.on("click", (event) => {
        const hits = instance.queryRenderedFeatures(event.point, { layers: ["sweep-hit"] });
        if (!hits.length) {
          setSelection(null);
          instance.setFilter("sweep-selected", ["==", ["get", "i"], -1]);
          return;
        }
        const index = hits[0].properties!.i as number;
        const dataset = data.current!;
        const schedule = dataset.schedules[dataset.scheduleOf[index]];
        instance.setFilter("sweep-selected", ["==", ["get", "i"], index]);
        setSelection({ schedule, occurrence: nextSweep(schedule, new Date()) });
      });
      instance.on("mouseenter", "sweep-hit", () => {
        instance.getCanvas().style.cursor = "pointer";
      });
      instance.on("mouseleave", "sweep-hit", () => {
        instance.getCanvas().style.cursor = "";
      });

      setStatus("ready");
    }

    load().catch((cause) => {
      if (cancelled) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus("error");
    });

    return () => {
      cancelled = true;
      window.removeEventListener("resize", resize);
      instance.remove();
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const instance = map.current;
    const dataset = data.current;
    if (!instance || !dataset || status !== "ready") return;
    const now = new Date();
    const hoursBySchedule = dataset.schedules.map((s) => hoursUntil(s, now));
    for (const feature of features.current) {
      feature.properties.h = hoursBySchedule[dataset.scheduleOf[feature.properties.i]];
    }
    (instance.getSource("sweep") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: features.current,
    } as any);
    setSelection((current) =>
      current ? { schedule: current.schedule, occurrence: nextSweep(current.schedule, now) } : null,
    );
  }, [tick, status]);

  function locate() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const instance = map.current;
        if (!instance) return;
        const center: [number, number] = [position.coords.longitude, position.coords.latitude];
        instance.flyTo({ center, zoom: 16.5, duration: 1200 });
        if (marker.current) marker.current.setLngLat(center);
        else marker.current = new maplibregl.Marker({ color: "#f8fafc" }).setLngLat(center).addTo(instance);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  return (
    <>
      <title>sweepmaps — Boston street cleaning</title>
      <div className="relative h-dvh w-full overflow-hidden bg-[#0a0d12]">
        {/* Positioned inline deliberately: MapLibre adds .maplibregl-map to this element, and that
            rule sets position:relative, which would collapse an equal-specificity utility class. */}
        <div ref={container} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />

        <header className="pointer-events-none absolute top-0 left-0 z-10 p-4 sm:p-5">
          <div className="pointer-events-auto rounded-lg border border-white/10 bg-[#0d1117]/85 px-4 py-3 shadow-2xl backdrop-blur-md">
            <h1 className="text-xl font-semibold leading-none tracking-tight text-slate-50">sweepmaps</h1>
            <p className="mt-1.5 text-xs text-slate-400">
              Boston street cleaning
            </p>
            <div className="mt-3 hidden gap-[3px] sm:grid">
              {LEGEND.map((entry) => (
                <div key={entry.label} className="flex items-center gap-2">
                  <span className="h-[3px] w-6 rounded-full" style={{ backgroundColor: entry.color }} />
                  <span className="text-[11px] text-slate-400">{entry.label}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-[3px] sm:hidden">
              {LEGEND.map((entry) => (
                <span key={entry.label} className="h-[3px] w-5 rounded-full" style={{ backgroundColor: entry.color }} />
              ))}
            </div>
          </div>
        </header>

        <button
          onClick={locate}
          aria-label="Locate me"
          title="Locate me"
          className={`absolute top-4 right-4 z-10 grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-[#0d1117]/85 text-slate-200 shadow-2xl backdrop-blur-md transition hover:border-white/25 hover:text-white active:scale-95 sm:top-5 sm:right-5 ${
            locating ? "animate-pulse text-sky-300" : ""
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.75">
            <circle cx="12" cy="12" r="7" />
            <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
            <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" strokeLinecap="round" />
          </svg>
        </button>

        {status === "ready" && mapError && (
          <div className="absolute inset-x-0 top-0 z-30 flex justify-center p-3">
            <p className="max-w-lg rounded-md border border-rose-500/40 bg-rose-950/90 px-3 py-2 text-center text-[11px] text-rose-200 shadow-2xl backdrop-blur-md">
              The map layer failed to draw: {mapError}
            </p>
          </div>
        )}

        {status !== "ready" && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-[#0a0d12] p-6">
            <div className="text-center">
              <p className="text-2xl font-semibold tracking-tight text-slate-100">sweepmaps</p>
              {status === "loading" ? (
                <p className="mt-2 animate-pulse text-sm text-slate-500">
                  Loading Boston…
                </p>
              ) : (
                <p className="mt-3 max-w-xs text-xs leading-relaxed text-rose-300">{error}</p>
              )}
            </div>
          </div>
        )}

        {selection && (
          <div className="absolute bottom-0 left-0 z-10 w-full p-4 sm:max-w-sm sm:p-5">
            <div className="rounded-lg border border-white/10 bg-[#0d1117]/92 p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold leading-tight text-slate-50">{selection.schedule.street}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selection.schedule.hood}
                    {selection.schedule.side !== "none" && ` · ${selection.schedule.side} side`}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setSelection(null);
                    map.current?.setFilter("sweep-selected", ["==", ["get", "i"], -1]);
                  }}
                  className="-mt-1 -mr-1 rounded p-1 text-slate-500 transition hover:text-slate-200"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              <p className="mt-3 text-lg font-semibold text-slate-100">
                Next sweep {formatCountdown(selection.occurrence, new Date())}
              </p>
              <p className="text-sm text-slate-400">
                {formatWhen(selection.occurrence)}
                {selection.occurrence &&
                  ` · ${formatTime(selection.schedule.start)}–${formatTime(selection.schedule.end)}`}
              </p>

              <dl className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs">
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-slate-500">Schedule</dt>
                  <dd className="text-slate-300">{describeDays(selection.schedule)}</dd>
                </div>
                {selection.schedule.from && (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-slate-500">Block</dt>
                    <dd className="text-slate-300">
                      {selection.schedule.from} → {selection.schedule.to}
                    </dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-slate-500">Season</dt>
                  <dd className="text-slate-300">
                    {selection.schedule.yearRound ? "Year round" : "April – November"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
