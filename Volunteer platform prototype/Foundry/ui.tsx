import React from "react";
import { TYPE_COLORS } from "./api";

export function Panel({ title, hint, right, children, className = "" }: { title?: string; hint?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded border border-slate-800 bg-slate-900/40 ${className}`}>
      {(title || right) && (
        <header className="flex items-baseline justify-between gap-3 border-b border-slate-800 px-3 py-2">
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-400">{title}</h2>
            {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
          </div>
          {right}
        </header>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded border border-slate-800 bg-slate-900/60 px-3 py-2">
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className="mt-1 font-mono text-xl text-slate-100">{value}</div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

export function TypeBadge({ type }: { type: string }) {
  const color = TYPE_COLORS[type] ?? "#94a3b8";
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider" style={{ color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {type}
    </span>
  );
}

export function Button({
  children,
  onClick,
  active,
  disabled,
  tone = "default",
  className = "",
  title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  tone?: "default" | "primary" | "ghost" | "danger";
  className?: string;
  title?: string;
}) {
  const tones: Record<string, string> = {
    default: "border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-500 hover:bg-slate-800",
    primary: "border-cyan-600/70 bg-cyan-600/15 text-cyan-200 hover:bg-cyan-600/25",
    ghost: "border-transparent bg-transparent text-slate-400 hover:text-slate-100",
    danger: "border-rose-800 bg-rose-900/20 text-rose-200 hover:bg-rose-900/40",
  };
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`rounded border px-2 py-1 font-mono text-[11px] uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "border-cyan-500 bg-cyan-500/20 text-cyan-100" : tones[tone]
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded border border-slate-700 bg-slate-950/70 px-2 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-600 focus:outline-none ${props.className ?? ""}`}
    />
  );
}

export function Table<T>({
  rows,
  columns,
  onRow,
  selected,
  empty = "No results",
}: {
  rows: T[];
  columns: Array<{ key: string; label: string; render: (row: T) => React.ReactNode; align?: "left" | "right"; width?: string; sortKey?: string }>;
  onRow?: (row: T) => void;
  selected?: (row: T) => boolean;
  empty?: string;
}) {
  if (!rows.length) return <p className="px-1 py-6 text-center text-sm text-slate-500">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-800">
            {columns.map((c) => (
              <th
                key={c.key}
                style={{ width: c.width }}
                className={`px-2 py-1.5 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-slate-500 ${c.align === "right" ? "text-right" : "text-left"}`}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              onClick={() => onRow?.(row)}
              className={`border-b border-slate-800/60 transition ${onRow ? "cursor-pointer hover:bg-slate-800/50" : ""} ${selected?.(row) ? "bg-cyan-950/40" : ""}`}
            >
              {columns.map((c) => (
                <td key={c.key} className={`px-2 py-1.5 text-slate-300 ${c.align === "right" ? "text-right font-mono" : ""}`}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FacetList({
  title,
  items,
  selected,
  onToggle,
  max = 8,
}: {
  title: string;
  items: Array<{ value: string; count: number }>;
  selected: string[];
  onToggle: (value: string) => void;
  max?: number;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const visible = expanded ? items : items.slice(0, max);
  const top = items[0]?.count ?? 1;
  if (!items.length) return null;
  return (
    <div className="border-b border-slate-800 px-3 py-2">
      <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{title}</div>
      <ul className="space-y-0.5">
        {visible.map((item) => {
          const on = selected.includes(item.value);
          return (
            <li key={item.value}>
              <button
                type="button"
                onClick={() => onToggle(item.value)}
                className={`group relative flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-[12px] ${
                  on ? "bg-cyan-500/15 text-cyan-100" : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                }`}
              >
                <span
                  className="absolute inset-y-0 left-0 rounded-l bg-slate-700/40"
                  style={{ width: `${Math.max(3, (item.count / top) * 100)}%` }}
                  aria-hidden
                />
                <span className="relative truncate">{item.value}</span>
                <span className="relative font-mono text-[10px] text-slate-500">{item.count}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {items.length > max && (
        <button type="button" onClick={() => setExpanded(!expanded)} className="mt-1 font-mono text-[10px] uppercase tracking-wider text-slate-500 hover:text-cyan-300">
          {expanded ? "less" : `+${items.length - max} more`}
        </button>
      )}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 px-1 py-6 font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">
      <span className="h-2 w-2 animate-ping rounded-full bg-cyan-400" />
      {label}
    </div>
  );
}

export function ErrorNote({ error }: { error: string }) {
  return <div className="rounded border border-rose-900 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">{error}</div>;
}

export function Pill({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "cyan" | "amber" | "rose" | "emerald" }) {
  const tones: Record<string, string> = {
    slate: "border-slate-700 text-slate-300",
    cyan: "border-cyan-700 text-cyan-200",
    amber: "border-amber-700 text-amber-200",
    rose: "border-rose-800 text-rose-200",
    emerald: "border-emerald-700 text-emerald-200",
  };
  return <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${tones[tone]}`}>{children}</span>;
}
