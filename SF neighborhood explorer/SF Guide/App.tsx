import { useEffect, useMemo, useRef, useState } from "react";
import { HOODS, ITINERARY, RULES, TIERS, type Hood, type Tier } from "./data";

const Z = 14;
const TILE = 256;
const WORLD = TILE * 2 ** Z;
const BOUNDS = { north: 37.8215, south: 37.7130, west: -122.5185, east: -122.3775 };

const projX = (lng: number) => ((lng + 180) / 360) * WORLD;
const projY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD;
};

const originX = projX(BOUNDS.west);
const originY = projY(BOUNDS.north);
const mapW = projX(BOUNDS.east) - originX;
const mapH = projY(BOUNDS.south) - originY;

const TILES: { key: string; src: string; left: number; top: number }[] = [];
for (let tx = Math.floor(originX / TILE); tx <= Math.floor((originX + mapW) / TILE); tx++) {
  for (let ty = Math.floor(originY / TILE); ty <= Math.floor((originY + mapH) / TILE); ty++) {
    TILES.push({
      key: `${tx}-${ty}`,
      src: `https://a.basemaps.cartocdn.com/dark_all/${Z}/${tx}/${ty}.png`,
      left: tx * TILE - originX,
      top: ty * TILE - originY,
    });
  }
}

const ORDER: Tier[] = ["must", "good", "caution", "skip"];

export default function App() {
  const [active, setActive] = useState<Record<Tier, boolean>>({
    must: true,
    good: true,
    caution: true,
    skip: true,
  });
  const [selected, setSelected] = useState<string>("North Beach");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / mapW);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const shown = useMemo(() => HOODS.filter((h) => active[h.tier]), [active]);
  const hood = HOODS.find((h) => h.name === selected) ?? HOODS[0];
  const grouped = useMemo(
    () => ORDER.map((t) => ({ tier: t, items: HOODS.filter((h) => h.tier === t) })),
    [],
  );

  return (
    <div className="min-h-screen bg-[#0e1014] text-[#e8e4dc] antialiased selection:bg-[#f4a259] selection:text-[#0e1014]">
      <title>San Francisco, first time — a neighborhood map</title>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,400;0,6..96,600;1,6..96,400&family=Karla:wght@300;400;600&display=swap"
      />
      <style>{`
        :root { --serif: "Bodoni Moda", Georgia, serif; --sans: "Karla", ui-sans-serif, sans-serif; }
        body { font-family: var(--sans); }
        .serif { font-family: var(--serif); }
        .grain::before {
          content: ""; position: fixed; inset: 0; pointer-events: none; z-index: 50; opacity: .05;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E");
        }
        @keyframes rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        .rise { animation: rise .7s cubic-bezier(.2,.7,.2,1) both; }
      `}</style>

      <div className="grain" />

      <header className="relative overflow-hidden border-b border-white/10">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              "radial-gradient(120% 90% at 12% 0%, #2b3340 0%, transparent 55%), radial-gradient(90% 70% at 95% 20%, #4a3326 0%, transparent 60%)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-6 pt-16 pb-12 sm:pt-24">
          <p className="rise text-[11px] uppercase tracking-[0.45em] text-[#f4a259]">
            A first visit · on foot
          </p>
          <h1 className="rise serif mt-5 text-5xl leading-[0.92] sm:text-7xl" style={{ animationDelay: ".08s" }}>
            San Francisco,
            <br />
            <span className="italic text-[#7fb7be]">where to walk</span>
          </h1>
          <p className="rise mt-7 max-w-2xl text-lg font-light leading-relaxed text-[#c9c4ba]" style={{ animationDelay: ".16s" }}>
            Nineteen neighborhoods, ranked honestly: the ones that hold the city's history and
            its best views, the ones worth an hour, and the handful you should not walk through.
            Tap any marker.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12">
        <div className="flex flex-wrap items-center gap-2">
          {ORDER.map((t) => (
            <button
              key={t}
              onClick={() => setActive((a) => ({ ...a, [t]: !a[t] }))}
              className={`group flex items-center gap-2 rounded-full border px-4 py-2 text-xs uppercase tracking-[0.18em] transition ${
                active[t]
                  ? "border-white/25 bg-white/5 text-[#e8e4dc]"
                  : "border-white/10 text-white/35"
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full transition"
                style={{ background: active[t] ? TIERS[t].color : "transparent", boxShadow: `inset 0 0 0 1px ${TIERS[t].color}` }}
              />
              {TIERS[t].label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#141821]">
            <div ref={wrapRef} className="relative w-full" style={{ height: mapH * scale }}>
              <div
                className="absolute top-0 left-0 origin-top-left"
                style={{ width: mapW, height: mapH, transform: `scale(${scale})` }}
              >
                {TILES.map((t) => (
                  <img
                    key={t.key}
                    src={t.src}
                    alt=""
                    width={TILE}
                    height={TILE}
                    loading="lazy"
                    className="absolute select-none"
                    style={{ left: t.left, top: t.top }}
                  />
                ))}
              </div>
              {shown.map((h) => {
                const left = (projX(h.lng) - originX) * scale;
                const top = (projY(h.lat) - originY) * scale;
                const isSel = h.name === selected;
                const color = TIERS[h.tier].color;
                return (
                  <button
                    key={h.name}
                    onClick={() => setSelected(h.name)}
                    className="absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
                    style={{ left, top, zIndex: isSel ? 30 : 10 }}
                    title={h.name}
                  >
                    <span className="relative flex items-center justify-center">
                      <span
                        className="block rounded-full transition-all duration-300"
                        style={{
                          width: isSel ? 18 : 11,
                          height: isSel ? 18 : 11,
                          background: color,
                          boxShadow: isSel
                            ? `0 0 0 4px ${color}33, 0 0 22px ${color}`
                            : "0 0 0 2px rgba(14,16,20,.9)",
                        }}
                      />
                      <span
                        className={`pointer-events-none absolute left-4 whitespace-nowrap text-[10px] leading-none tracking-wide transition ${
                          isSel ? "opacity-100" : "opacity-70"
                        }`}
                        style={{ color: isSel ? color : "#d6d1c8", textShadow: "0 1px 3px #0e1014, 0 0 6px #0e1014" }}
                      >
                        {h.name}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="border-t border-white/10 px-4 py-2 text-[10px] tracking-wide text-white/35">
              Basemap © OpenStreetMap contributors, © CARTO
            </p>
          </div>

          <aside className="rounded-lg border border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent p-6">
            <div className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full" style={{ background: TIERS[hood.tier].color }} />
              <span className="text-[11px] uppercase tracking-[0.3em]" style={{ color: TIERS[hood.tier].color }}>
                {TIERS[hood.tier].label}
              </span>
            </div>
            <h2 className="serif mt-3 text-3xl leading-tight">{hood.name}</h2>
            <p className="mt-1 text-sm italic text-[#9d988e]">{hood.tag}</p>
            <p className="mt-5 leading-relaxed text-[#d8d3c9]">{hood.blurb}</p>

            <h3 className="mt-7 text-[11px] uppercase tracking-[0.3em] text-[#7fb7be]">The history</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#bdb8ae]">{hood.history}</p>

            {hood.dos.length > 0 && (
              <>
                <h3 className="mt-7 text-[11px] uppercase tracking-[0.3em] text-[#7fb7be]">Do this</h3>
                <ul className="mt-3 space-y-2">
                  {hood.dos.map((d) => (
                    <li key={d} className="flex gap-3 text-sm text-[#d8d3c9]">
                      <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#f4a259]" />
                      {d}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {hood.heads_up && (
              <div className="mt-7 rounded border-l-2 border-[#d98c8c] bg-[#d98c8c]/10 px-4 py-3">
                <p className="text-[11px] uppercase tracking-[0.3em] text-[#d98c8c]">Heads up</p>
                <p className="mt-2 text-sm leading-relaxed text-[#e3d9d5]">{hood.heads_up}</p>
              </div>
            )}
          </aside>
        </div>

        <section className="mt-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {grouped.map(({ tier, items }) => (
            <div key={tier}>
              <h3 className="serif text-xl" style={{ color: TIERS[tier].color }}>
                {TIERS[tier].label}
              </h3>
              <p className="mt-1 text-xs text-white/40">{TIERS[tier].note}</p>
              <ul className="mt-4 space-y-1">
                {items.map((h) => (
                  <li key={h.name}>
                    <button
                      onClick={() => {
                        setActive((a) => ({ ...a, [h.tier]: true }));
                        setSelected(h.name);
                        wrapRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}
                      className={`w-full border-b border-white/5 py-1.5 text-left text-sm transition hover:text-white ${
                        h.name === selected ? "text-white" : "text-[#a9a49b]"
                      }`}
                    >
                      {h.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="mt-20">
          <h2 className="serif text-4xl">Three days, no wasted walking</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {ITINERARY.map((d) => (
              <article key={d.day} className="rounded-lg border border-white/10 p-6">
                <p className="text-[11px] uppercase tracking-[0.35em] text-[#f4a259]">{d.day}</p>
                <h3 className="serif mt-3 text-2xl leading-tight">{d.title}</h3>
                <p className="mt-4 text-sm leading-relaxed text-[#7fb7be]">{d.line}</p>
                <p className="mt-3 text-sm leading-relaxed text-[#a9a49b]">{d.note}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-20 rounded-lg border border-white/10 bg-white/[0.03] p-8">
          <h2 className="serif text-4xl">Seven things a local would tell you</h2>
          <ol className="mt-8 grid gap-x-10 gap-y-5 sm:grid-cols-2">
            {RULES.map((r, i) => (
              <li key={r} className="flex gap-4">
                <span className="serif text-2xl text-[#f4a259]">{String(i + 1).padStart(2, "0")}</span>
                <span className="pt-1.5 text-sm leading-relaxed text-[#c9c4ba]">{r}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-white/10 px-6 py-10 text-center text-xs tracking-wide text-white/35">
        Written for a first visit. Judgments are opinionated by design — conditions on the street
        change, so trust what you see over what you read.
      </footer>
    </div>
  );
}
