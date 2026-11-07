import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { agentTone, CATEGORIES, categoryOf, clock, dateTime, describeEvent, usd } from "../lib/format";
import type { Agent, EventRecord } from "../lib/types";
import type { TaskData } from "../lib/useMission";
import { Dot, Empty, Meter, SectionTitle } from "./ui";

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(800);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(320, Math.floor(e[0]!.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function OrgView({
  task,
  now,
  selected,
  onSelect,
  onOpen,
  onArtifact,
}: {
  task: TaskData;
  now: number;
  selected: string;
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  onArtifact: (id: string) => void;
}) {
  const state = task.state;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSelect(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSelect]);

  if (!state || state.order.length === 0) return <div className="p-5"><Empty>The coordinator appears here once the scheduler starts the task.</Empty></div>;
  const agents = state.order.map((id) => state.agents[id]!).filter(Boolean);
  const final = state.finals.at(-1);

  return (
    <div className="grid gap-5 p-5 xl:grid-cols-[minmax(340px,0.9fr)_1.6fr]">
      <section>
        <SectionTitle right={selected ? <button type="button" className="text-xs text-dim hover:text-ink" onClick={() => onSelect(null)}>Clear selection (Esc)</button> : <span className="text-xs text-faint">Click to focus · double-click to open</span>}>
          Organization
        </SectionTitle>
        <Tree agents={agents} selected={selected} onSelect={onSelect} onOpen={onOpen} task={task} />
      </section>
      <section className="min-w-0 space-y-5">
        <div>
          <SectionTitle right={<Legend />}>Activity lanes</SectionTitle>
          <Lanes task={task} agents={agents} now={now} selected={selected} onSelect={onSelect} />
        </div>
        {final && (
          <div className={`panel corner p-4 ${final.acceptedGaps ? "border-warn/40" : "border-go/40"}`}>
            <SectionTitle right={<span className="font-mono text-[11px] text-faint">{dateTime(final.at)}</span>}>Final delivery</SectionTitle>
            <div className="mb-3 flex flex-wrap gap-2">
              {final.gates.map((g) => (
                <span key={g.name} title={g.detail} className={`rounded-[3px] border px-2 py-0.5 font-mono text-[11px] ${g.passed ? "border-go/40 text-go" : "border-stop/50 text-stop"}`}>
                  {g.passed ? "✓" : "✕"} {g.name}
                </span>
              ))}
            </div>
            <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink/90">{final.summary}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {final.artifactIds.map((a) => (
                <button key={a} type="button" className="btn" onClick={() => onArtifact(a)}>
                  Open {state.artifacts.find((x) => x.id === a)?.kind ?? "artifact"} {a}
                </button>
              ))}
            </div>
          </div>
        )}
        <SpendTable agents={agents} selected={selected} onSelect={onSelect} />
      </section>
    </div>
  );
}

function Tree({ agents, selected, onSelect, onOpen, task }: { agents: Agent[]; selected: string; onSelect: (id: string | null) => void; onOpen: (id: string) => void; task: TaskData }) {
  const children = useMemo(() => {
    const m = new Map<string | null, Agent[]>();
    for (const a of agents) m.set(a.parentId, [...(m.get(a.parentId) ?? []), a]);
    return m;
  }, [agents]);
  const name = (id: string) => task.state?.agents[id]?.name ?? id;
  const render = (a: Agent, last: boolean, depth: number) => {
    const tone = agentTone(a.status);
    const kids = children.get(a.id) ?? [];
    const dim = selected && selected !== a.id;
    const waitingOn = a.deferred.map((d) => (d.kind === "job" ? "tool runner" : d.kind === "approval" ? "your approval" : "team")).filter((v, i, s) => s.indexOf(v) === i);
    const role = task.spec.catalog.roles[a.role];
    return (
      <li key={a.id} className="relative">
        {depth > 0 && (
          <>
            <span aria-hidden className={`absolute -left-4 top-0 w-px bg-line-strong ${last ? "h-6" : "h-full"}`} />
            <span aria-hidden className="absolute -left-4 top-6 h-px w-4 bg-line-strong" />
          </>
        )}
        <button
          type="button"
          onClick={() => onSelect(selected === a.id ? null : a.id)}
          onDoubleClick={() => onOpen(a.id)}
          className={`rise mb-2 block w-full rounded-[4px] border bg-panel p-2.5 text-left transition-[opacity,border-color] ${selected === a.id ? "border-signal" : "border-line hover:border-line-strong"} ${dim ? "opacity-45" : ""}`}
        >
          <div className="flex items-center gap-2">
            <Dot className={tone.dot} pulse={a.status === "ready" && task.state?.status === "running"} />
            <span className="truncate font-display text-[14px] font-semibold tracking-wide">{a.name}</span>
            <span className="rounded-[2px] bg-raised px-1.5 font-mono text-[10.5px] text-signal">{role?.label ?? a.role}</span>
            <span className={`ml-auto shrink-0 font-mono text-[10.5px] ${tone.text}`}>{tone.label}</span>
          </div>
          {a.persona && <div className="mt-1 line-clamp-1 text-xs italic text-dim">{a.persona}</div>}
          <div className="mt-1 line-clamp-2 text-xs text-faint">{a.assignment}</div>
          <div className="mt-2 flex items-center gap-2">
            <Meter spent={a.spentUsd} total={a.budgetUsd} height={3} />
            <span className="tabular shrink-0 font-mono text-[10.5px] text-dim">
              {usd(a.spentUsd)}/{usd(a.budgetUsd)}
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 font-mono text-[10.5px] text-faint">
            <span>{a.profile}</span>
            <span>{a.turns} turns</span>
            <span>{a.tools.length} tools{a.grants.length ? ` (+${a.grants.length} granted)` : ""}</span>
            {a.revisionRounds > 0 && <span className="text-warn">{a.revisionRounds} revision{a.revisionRounds > 1 ? "s" : ""}</span>}
            {a.hasWorkspace && <span>workspace</span>}
            {a.status === "waiting" && waitingOn.length > 0 && <span className="text-wait">waiting on {waitingOn.join(", ")}</span>}
            {a.imported.length > 0 && <span>imported {a.imported.length}</span>}
            {a.parentId && depth === 0 && <span>child of {name(a.parentId)}</span>}
          </div>
          {a.statusReason && (a.status === "failed" || a.status === "stopped" || a.status === "budget_exhausted") && <div className="mt-1 text-xs text-stop">{a.statusReason}</div>}
        </button>
        {kids.length > 0 && <ul className="ml-6">{kids.map((k, i) => render(k, i === kids.length - 1, depth + 1))}</ul>}
      </li>
    );
  };
  const roots = agents.filter((a) => !a.parentId || !task.state?.agents[a.parentId]);
  return <ul>{roots.map((r, i) => render(r, i === roots.length - 1, 0))}</ul>;
}

function Legend() {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {CATEGORIES.map((c) => (
        <span key={c.id} className="flex items-center gap-1 font-mono text-[10.5px] text-faint">
          <span className="inline-block h-2.5 w-1 rounded-[1px]" style={{ background: c.hex }} />
          {c.label}
        </span>
      ))}
    </span>
  );
}

const STATUS_HEX: Record<string, string> = { done: "#4ade80", failed: "#f87171", stopped: "#66746d", budget_exhausted: "#f87171" };

function niceStep(spanMs: number) {
  const steps = [10e3, 30e3, 60e3, 120e3, 300e3, 600e3, 900e3, 1800e3, 3600e3];
  return steps.find((s) => spanMs / s <= 8) ?? 7200e3;
}

function Lanes({ task, agents, now, selected, onSelect }: { task: TaskData; agents: Agent[]; now: number; selected: string; onSelect: (id: string | null) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<EventRecord | null>(null);
  const state = task.state!;
  const start = state.startedAt ?? task.spec.createdAt;
  const end = Math.max(start + 30_000, state.endedAt ?? now);
  const labelW = 120;
  const plotW = width - labelW - 8;
  const rowH = 26;
  const top = 18;
  const h = top + agents.length * rowH + 4;
  const x = (t: number) => labelW + ((Math.min(Math.max(t, start), end) - start) / (end - start)) * plotW;
  const step = niceStep(end - start);
  const ticks: number[] = [];
  for (let t = start + step; t < end; t += step) ticks.push(t);
  const row = new Map(agents.map((a, i) => [a.id, i]));
  const byAgent = task.events.filter((e) => e.agentId && row.has(e.agentId) && e.type !== "budget.reserved");
  const name = (id?: string | null) => (id && state.agents[id]?.name) || "task";

  return (
    <div ref={ref} className="panel relative overflow-hidden p-2">
      <svg width={width - 16} height={h} role="img" aria-label="Agent activity over time" className="block select-none">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={top - 4} y2={h} stroke="#26302c" />
            <text x={x(t)} y={10} textAnchor="middle" className="fill-faint font-mono text-[9.5px]">
              {t - start >= 60000 && (t - start) % 60000 === 0 ? `+${(t - start) / 60000}m` : `+${Math.round((t - start) / 1000)}s`}
            </text>
          </g>
        ))}
        {agents.map((a, i) => {
          const y = top + i * rowH;
          const dim = selected && selected !== a.id;
          const tone = agentTone(a.status);
          return (
            <g key={a.id} opacity={dim ? 0.3 : 1} className="cursor-pointer transition-opacity" onClick={() => onSelect(selected === a.id ? null : a.id)}>
              <rect x={0} y={y} width={width} height={rowH} fill={selected === a.id ? "rgba(255,178,26,0.06)" : "transparent"} />
              <text x={4} y={y + rowH / 2 + 4} className={`font-mono text-[11px] ${selected === a.id ? "fill-signal" : "fill-dim"}`}>
                {a.name.length > 15 ? `${a.name.slice(0, 14)}…` : a.name}
              </text>
              <rect x={x(a.createdAt)} y={y + rowH / 2 - 1} width={Math.max(2, x(a.endedAt ?? (task.state?.endedAt ?? now)) - x(a.createdAt))} height={2} fill="#36423d" />
              {a.endedAt && <circle cx={x(a.endedAt)} cy={y + rowH / 2} r={3} fill={STATUS_HEX[a.status] ?? "#9aa8a1"}><title>{tone.label}</title></circle>}
            </g>
          );
        })}
        {byAgent.map((e) => {
          const i = row.get(e.agentId!)!;
          const y = top + i * rowH;
          const cat = CATEGORIES.find((c) => c.id === categoryOf(e.type))!;
          const tall = e.type === "agent.turn" || e.type === "artifact.created" || e.type === "final.submitted" || e.type === "review.submitted";
          const dim = selected && selected !== e.agentId;
          return (
            <rect
              key={e.seq}
              x={x(e.at) - 1}
              y={y + (tall ? 5 : 8)}
              width={tall ? 3 : 2}
              height={tall ? rowH - 10 : rowH - 16}
              fill={cat.hex}
              opacity={dim ? 0.2 : 0.9}
              className="cursor-pointer"
              onMouseEnter={() => setHover(e)}
              onMouseLeave={() => setHover((h) => (h?.seq === e.seq ? null : h))}
              onClick={() => onSelect(e.agentId!)}
            />
          );
        })}
      </svg>
      <div className="h-5 truncate px-1 font-mono text-[11px] text-dim">
        {hover ? (
          <>
            <span className="text-faint">{clock(hover.at)}</span> <span className="text-signal">{name(hover.agentId)}</span> {describeEvent(hover, name)}
          </>
        ) : (
          <span className="text-faint">Hover a mark for details. Tall marks are model turns, artifacts and reviews; dots mark when an agent ended.</span>
        )}
      </div>
    </div>
  );
}

function SpendTable({ agents, selected, onSelect }: { agents: Agent[]; selected: string; onSelect: (id: string | null) => void }) {
  const total = agents.reduce((s, a) => s + a.spentUsd, 0) || 1;
  const sorted = [...agents].sort((a, b) => b.spentUsd - a.spentUsd);
  return (
    <div>
      <SectionTitle>Spend by agent</SectionTitle>
      <table className="w-full text-left text-[12.5px]">
        <thead>
          <tr className="label-caps">
            <th className="py-1 font-semibold">Agent</th>
            <th className="py-1 font-semibold">Share</th>
            <th className="py-1 text-right font-semibold">Spent</th>
            <th className="py-1 text-right font-semibold">Turns</th>
            <th className="py-1 text-right font-semibold">Out tokens</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((a) => (
            <tr key={a.id} onClick={() => onSelect(selected === a.id ? null : a.id)} className={`cursor-pointer border-t border-line/60 hover:bg-raised ${selected && selected !== a.id ? "opacity-45" : ""}`}>
              <td className="py-1.5 pr-2">
                {a.name} <span className="font-mono text-[10.5px] text-faint">{a.role}</span>
              </td>
              <td className="w-1/3 py-1.5 pr-3">
                <div className="h-1.5 rounded-[1px] bg-line">
                  <div className="h-full rounded-[1px] bg-signal/80 transition-[width] duration-500" style={{ width: `${(a.spentUsd / total) * 100}%` }} />
                </div>
              </td>
              <td className="tabular py-1.5 text-right font-mono">{usd(a.spentUsd)}</td>
              <td className="tabular py-1.5 text-right font-mono text-dim">{a.turns}</td>
              <td className="tabular py-1.5 text-right font-mono text-dim">{a.usage.outputTokens.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
