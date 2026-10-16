import React from "react";

const AXIS = "#334155";
const TEXT = "#64748b";

export function BarRows({
  data,
  selected = [],
  onSelect,
  format = (v: number) => String(v),
  color = "#22d3ee",
  height = 18,
}: {
  data: Array<{ label: string; value: number }>;
  selected?: string[];
  onSelect?: (label: string) => void;
  format?: (v: number) => string;
  color?: string;
  height?: number;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="py-4 text-center text-xs text-slate-500">No data</p>;
  return (
    <ul className="space-y-1">
      {data.map((d) => {
        const on = selected.includes(d.label);
        const dim = selected.length > 0 && !on;
        return (
          <li key={d.label}>
            <button
              type="button"
              onClick={() => onSelect?.(d.label)}
              className={`group flex w-full items-center gap-2 text-left ${onSelect ? "cursor-pointer" : "cursor-default"}`}
              style={{ height }}
            >
              <span className={`w-[46%] shrink-0 truncate text-[12px] ${on ? "text-cyan-200" : dim ? "text-slate-600" : "text-slate-300"}`}>{d.label}</span>
              <span className="relative h-2.5 flex-1 rounded-sm bg-slate-800/70">
                <span
                  className="absolute inset-y-0 left-0 rounded-sm transition-all duration-500"
                  style={{ width: `${(d.value / max) * 100}%`, background: color, opacity: dim ? 0.3 : 1 }}
                />
              </span>
              <span className={`w-16 shrink-0 text-right font-mono text-[11px] ${dim ? "text-slate-600" : "text-slate-400"}`}>{format(d.value)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function StackedTimeChart({
  data,
  keys,
  colors,
  format = (v: number) => String(v),
  onBrush,
  height = 160,
}: {
  data: Array<{ label: string } & Record<string, number | string>>;
  keys: string[];
  colors: Record<string, string>;
  format?: (v: number) => string;
  onBrush?: (from: string, to: string) => void;
  height?: number;
}) {
  const [hover, setHover] = React.useState<number | null>(null);
  const totals = data.map((d) => keys.reduce((sum, k) => sum + (Number(d[k]) || 0), 0));
  const max = Math.max(1, ...totals);
  const w = 100;
  const barW = data.length ? w / data.length : w;
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={0} x2={w} y1={height - f * (height - 18)} y2={height - f * (height - 18)} stroke={AXIS} strokeWidth={0.3} />
        ))}
        {data.map((d, i) => {
          let y = height - 18;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => onBrush?.(String(d.label), String(d.label))}>
              <rect x={i * barW} y={0} width={barW} height={height - 18} fill={hover === i ? "#1e293b" : "transparent"} />
              {keys.map((k) => {
                const v = Number(d[k]) || 0;
                const h = (v / max) * (height - 22);
                y -= h;
                return <rect key={k} x={i * barW + barW * 0.12} y={y} width={barW * 0.76} height={Math.max(0, h)} fill={colors[k] ?? "#38bdf8"} opacity={hover === null || hover === i ? 0.95 : 0.45} />;
              })}
            </g>
          );
        })}
        {data.map((d, i) =>
          i % Math.ceil(data.length / 8 || 1) === 0 ? (
            <text key={`t${i}`} x={i * barW + barW / 2} y={height - 5} fontSize={4} fill={TEXT} textAnchor="middle" fontFamily="ui-monospace">
              {String(d.label).slice(2)}
            </text>
          ) : null,
        )}
      </svg>
      <div className="mt-1 flex h-4 items-center justify-between font-mono text-[10px] text-slate-500">
        <span>{data[0]?.label ?? ""}</span>
        {hover !== null && data[hover] && (
          <span className="text-slate-300">
            {String(data[hover].label)} · {format(totals[hover])}
          </span>
        )}
        <span>{data[data.length - 1]?.label ?? ""}</span>
      </div>
    </div>
  );
}

export function LineChart({
  series,
  format = (v: number) => String(v),
  height = 150,
}: {
  series: Array<{ name: string; color: string; points: Array<{ x: number; y: number }> }>;
  format?: (v: number) => string;
  height?: number;
}) {
  const all = series.flatMap((s) => s.points);
  if (!all.length) return <p className="py-6 text-center text-xs text-slate-500">No financial facts ingested</p>;
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(...ys);
  const w = 320;
  const padL = 42;
  const padB = 18;
  const sx = (x: number) => padL + ((x - minX) / Math.max(1, maxX - minX)) * (w - padL - 6);
  const sy = (y: number) => height - padB - ((y - minY) / Math.max(1, maxY - minY)) * (height - padB - 8);
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }}>
        {[0, 0.5, 1].map((f) => {
          const y = sy(minY + f * (maxY - minY));
          return (
            <g key={f}>
              <line x1={padL} x2={w - 4} y1={y} y2={y} stroke={AXIS} strokeWidth={0.5} />
              <text x={2} y={y + 3} fontSize={7} fill={TEXT} fontFamily="ui-monospace">
                {format(minY + f * (maxY - minY))}
              </text>
            </g>
          );
        })}
        {series.map((s) => (
          <g key={s.name}>
            <path d={s.points.map((p, i) => `${i ? "L" : "M"}${sx(p.x)},${sy(p.y)}`).join(" ")} fill="none" stroke={s.color} strokeWidth={1.4} />
            {s.points.map((p) => (
              <circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r={1.6} fill={s.color} />
            ))}
          </g>
        ))}
        {Array.from(new Set(xs)).map((x) => (
          <text key={x} x={sx(x)} y={height - 5} fontSize={7} fill={TEXT} textAnchor="middle" fontFamily="ui-monospace">
            {x}
          </text>
        ))}
      </svg>
      <div className="flex flex-wrap gap-3 pt-1">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            <span className="h-1.5 w-3 rounded-sm" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Scatter({
  points,
  xLabel,
  yLabel,
  onSelect,
  format = (v: number) => String(v),
  height = 240,
}: {
  points: Array<{ id: string; label: string; x: number; y: number; color?: string }>;
  xLabel: string;
  yLabel: string;
  onSelect?: (id: string) => void;
  format?: (v: number) => string;
  height?: number;
}) {
  const [hover, setHover] = React.useState<string | null>(null);
  if (!points.length) return <p className="py-8 text-center text-xs text-slate-500">No data for the current filters</p>;
  const maxX = Math.max(...points.map((p) => p.x));
  const maxY = Math.max(...points.map((p) => p.y));
  const w = 360;
  const padL = 44;
  const padB = 24;
  const sx = (x: number) => padL + (x / (maxX || 1)) * (w - padL - 10);
  const sy = (y: number) => height - padB - (y / (maxY || 1)) * (height - padB - 12);
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full" style={{ height }}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={padL} x2={w - 6} y1={sy(f * maxY)} y2={sy(f * maxY)} stroke={AXIS} strokeWidth={0.4} />
          <text x={2} y={sy(f * maxY) + 3} fontSize={7} fill={TEXT} fontFamily="ui-monospace">
            {format(f * maxY)}
          </text>
          <text x={sx(f * maxX)} y={height - 12} fontSize={7} fill={TEXT} textAnchor="middle" fontFamily="ui-monospace">
            {format(f * maxX)}
          </text>
        </g>
      ))}
      <text x={w / 2} y={height - 2} fontSize={7} fill={TEXT} textAnchor="middle" fontFamily="ui-monospace">
        {xLabel}
      </text>
      <text x={4} y={10} fontSize={7} fill={TEXT} fontFamily="ui-monospace">
        {yLabel}
      </text>
      {points.map((p) => (
        <g key={p.id} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} onClick={() => onSelect?.(p.id)} className="cursor-pointer">
          <circle cx={sx(p.x)} cy={sy(p.y)} r={hover === p.id ? 4 : 2.6} fill={p.color ?? "#22d3ee"} opacity={hover && hover !== p.id ? 0.35 : 0.85} />
          {hover === p.id && (
            <text x={sx(p.x) + 6} y={sy(p.y) - 4} fontSize={8} fill="#e2e8f0" fontFamily="ui-monospace">
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
