import React from "react";
import { fmtMoney, fmtNum, type Dict } from "./api";
import { Panel, Button } from "./ui";
import { BarRows } from "./charts";

const GEO_URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json";

// us-atlas ships TopoJSON: quantized, delta-encoded arcs that have to be rebuilt into rings.
function decodeTopology(topology: Dict): Dict[] {
  const { scale, translate } = topology.transform;
  const arcs: number[][][] = topology.arcs.map((arc: number[][]) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
  const ring = (indexes: number[]): number[][] => {
    const points: number[][] = [];
    for (const index of indexes) {
      const arc = index < 0 ? [...arcs[~index]].reverse() : arcs[index];
      points.push(...(points.length ? arc.slice(1) : arc));
    }
    return points;
  };
  return (topology.objects.states.geometries as Dict[])
    .filter((geometry) => !["Alaska", "Hawaii", "Puerto Rico"].includes(geometry.properties?.name))
    .map((geometry) => ({
      name: geometry.properties?.name as string,
      rings: (geometry.type === "Polygon" ? [geometry.arcs] : geometry.arcs).flatMap((polygon: number[][]) => polygon.map(ring)),
    }));
}

type Point = Dict & { lat: number; lon: number };

const STATE_ABBR: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT",
  Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL",
  Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT",
  Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
  "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA",
  "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
  "Puerto Rico": "PR",
};

const W = 900;
const H = 520;
// Simple Albers-like projection tuned for the contiguous United States.
const project = (lat: number, lon: number): [number, number] => {
  const x = ((lon + 125) / 60) * W;
  const y = H - ((lat - 24) / 26) * H;
  return [x, y];
};

function pathFor(rings: number[][][]): string {
  return rings
    .map(
      (ring) =>
        ring
          .map((coord, i) => {
            const [x, y] = project(coord[1], coord[0]);
            return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" ") + " Z",
    )
    .join(" ");
}

export function MapView({
  points,
  byState,
  stateFilter,
  onToggleState,
  onOpenObject,
}: {
  points: Point[];
  byState: Array<{ value: string; count: number }>;
  stateFilter: string[];
  onToggleState: (value: string) => void;
  onOpenObject: (type: string, id: string) => void;
}) {
  const [features, setFeatures] = React.useState<Dict[] | null>(null);
  const [geoError, setGeoError] = React.useState(false);
  const [hover, setHover] = React.useState<Point | null>(null);
  const [sizeBy, setSizeBy] = React.useState<"revenue" | "filings">("revenue");

  React.useEffect(() => {
    fetch(GEO_URL)
      .then((r) => r.json())
      .then((topology) => setFeatures(decodeTopology(topology)))
      .catch(() => setGeoError(true));
  }, []);

  const maxMetric = Math.max(1, ...points.map((p) => Number(sizeBy === "revenue" ? p.revenue : p.filing_count) || 0));
  const radius = (p: Point) => {
    const v = Number(sizeBy === "revenue" ? p.revenue : p.filing_count) || 0;
    return 3 + Math.sqrt(v / maxMetric) * 14;
  };
  const highlighted = (p: Point) => !stateFilter.length || stateFilter.includes(p.state);

  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_280px]">
      <Panel
        title="Geospatial view"
        hint={`${points.length} geocoded headquarters · sized by ${sizeBy === "revenue" ? "latest reported revenue" : "filing volume"}`}
        right={
          <div className="flex gap-1">
            <Button active={sizeBy === "revenue"} onClick={() => setSizeBy("revenue")}>
              Revenue
            </Button>
            <Button active={sizeBy === "filings"} onClick={() => setSizeBy("filings")}>
              Filings
            </Button>
          </div>
        }
      >
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded bg-slate-950">
            {features?.map((f, i) => {
              const abbr = STATE_ABBR[f.name ?? ""] ?? "";
              const count = byState.find((s) => s.value === abbr)?.count ?? 0;
              const maxCount = Math.max(1, ...byState.map((s) => s.count));
              return (
                <path
                  key={i}
                  d={pathFor(f.rings as number[][][])}
                  fill={stateFilter.includes(abbr) ? "#0e7490" : count ? `rgba(34, 211, 238, ${0.08 + (count / maxCount) * 0.32})` : "#0f172a"}
                  stroke="#1e293b"
                  strokeWidth={0.6}
                  onClick={() => abbr && onToggleState(abbr)}
                  className="cursor-pointer transition-colors hover:stroke-cyan-400"
                >
                  <title>{`${f.name}: ${count} headquarters`}</title>
                </path>
              );
            })}
            {geoError && (
              <text x={W / 2} y={30} fontSize={12} fill="#64748b" textAnchor="middle" fontFamily="ui-monospace">
                Basemap unavailable — plotting headquarters on a lat/lon grid
              </text>
            )}
            {geoError &&
              [-120, -110, -100, -90, -80, -70].map((lon) => (
                <line key={lon} x1={project(24, lon)[0]} x2={project(50, lon)[0]} y1={0} y2={H} stroke="#111c2e" strokeWidth={0.5} />
              ))}
            {points.map((p) => {
              const [x, y] = project(p.lat, p.lon);
              const on = highlighted(p);
              return (
                <circle
                  key={p.cik}
                  cx={x}
                  cy={y}
                  r={radius(p)}
                  fill="#22d3ee"
                  fillOpacity={on ? 0.35 : 0.08}
                  stroke="#67e8f9"
                  strokeOpacity={on ? 0.9 : 0.15}
                  strokeWidth={1}
                  onMouseEnter={() => setHover(p)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => onOpenObject("company", p.cik)}
                  className="cursor-pointer transition-all"
                />
              );
            })}
          </svg>
          {hover && (
            <div className="pointer-events-none absolute left-3 top-3 rounded border border-slate-700 bg-slate-950/95 px-3 py-2 text-[12px] shadow-lg">
              <div className="text-slate-100">{hover.name}</div>
              <div className="text-slate-500">
                {hover.city}, {hover.state} · {hover.sic_desc ?? "—"}
              </div>
              <div className="font-mono text-slate-400">
                revenue {fmtMoney(hover.revenue)} · filings {fmtNum(hover.filing_count)}
              </div>
            </div>
          )}
        </div>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-slate-500">
          Click a state to cross-filter every view · click a marker to open the company
        </p>
      </Panel>

      <div className="space-y-3">
        <Panel title="Headquarters by state" hint="Click to cross-filter">
          <BarRows data={byState.slice(0, 14).map((s) => ({ label: s.value, value: s.count }))} selected={stateFilter} onSelect={onToggleState} format={fmtNum} />
        </Panel>
        <Panel title="Largest by revenue">
          <BarRows
            data={[...points]
              .filter((p) => Number(p.revenue) > 0 && highlighted(p))
              .sort((a, b) => Number(b.revenue) - Number(a.revenue))
              .slice(0, 10)
              .map((p) => ({ label: p.ticker || p.name, value: Number(p.revenue) }))}
            format={fmtMoney}
            color="#34d399"
          />
        </Panel>
      </div>
    </div>
  );
}
