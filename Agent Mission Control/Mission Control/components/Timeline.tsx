import { useMemo, useState } from "react";
import { CATEGORIES, categoryOf, clock, describeEvent, type EventCategory } from "../lib/format";
import type { EventRecord } from "../lib/types";
import type { TaskData } from "../lib/useMission";
import { Empty, JsonBlock } from "./ui";

const PAGE = 300;

const isProblem = (e: EventRecord) =>
  e.type === "agent.failed" ||
  e.type === "policy.denied" ||
  e.type === "budget.denied" ||
  e.type === "command.rejected" ||
  e.type === "final.blocked" ||
  e.type.startsWith("tool_runner.") ||
  (e.type === "tool.call" && e.data?.decision === "denied") ||
  (e.type === "tool.result" && e.data?.ok === false);

export function Timeline({
  task,
  selectedAgent,
  onSelectAgent,
  show,
  setShow,
}: {
  task: TaskData;
  selectedAgent: string;
  onSelectAgent: (id: string | null) => void;
  show: string;
  setShow: (s: string) => void;
}) {
  const [limit, setLimit] = useState(PAGE);
  const [problems, setProblems] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const cats = new Set((show ? show.split(",") : []) as EventCategory[]);
  const agents = task.state?.agents ?? {};
  const name = (id?: string | null) => (id && agents[id]?.name) || (id ? id : "task");

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of task.events) {
      if (selectedAgent && e.agentId !== selectedAgent) continue;
      const k = categoryOf(e.type);
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  }, [task.events, selectedAgent]);

  const filtered = useMemo(
    () =>
      task.events
        .filter((e) => (!selectedAgent || e.agentId === selectedAgent) && (cats.size === 0 || cats.has(categoryOf(e.type))) && (!problems || isProblem(e)))
        .reverse(),
    [task.events, selectedAgent, show, problems],
  );

  const toggle = (c: EventCategory) => {
    const next = new Set(cats);
    if (next.has(c)) next.delete(c);
    else next.add(c);
    setShow([...next].join(","));
  };

  return (
    <div className="p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="label-caps mr-1">Show</span>
        <button type="button" onClick={() => setShow("")} className={`rounded-[3px] border px-2 py-0.5 text-xs ${cats.size === 0 ? "border-signal text-ink" : "border-line text-faint hover:text-dim"}`}>
          All
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => toggle(c.id)}
            className={`flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 text-xs ${cats.has(c.id) ? "border-signal bg-raised text-ink" : "border-line text-dim hover:text-ink"}`}
          >
            <span className="inline-block h-2.5 w-1 rounded-[1px]" style={{ background: c.hex }} />
            {c.label}
            <span className="tabular font-mono text-[10.5px] text-faint">{counts[c.id] ?? 0}</span>
          </button>
        ))}
        <label className="ml-2 flex items-center gap-1.5 text-xs text-dim">
          <input type="checkbox" className="accent-[#ffb21a]" checked={problems} onChange={(e) => setProblems(e.target.checked)} />
          Denials and failures only
        </label>
        {selectedAgent && (
          <button type="button" className="ml-auto rounded-[3px] border border-signal/60 px-2 py-0.5 text-xs text-signal" onClick={() => onSelectAgent(null)}>
            Agent: {name(selectedAgent)} ✕
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <Empty>{task.events.length ? "No events match these filters." : "No events yet."}</Empty>
      ) : (
        <ol className="panel divide-y divide-line/60">
          {filtered.slice(0, limit).map((e) => {
            const cat = CATEGORIES.find((c) => c.id === categoryOf(e.type))!;
            const bad = isProblem(e);
            const expanded = open === e.seq;
            return (
              <li key={e.seq} className={bad ? "bg-stop/[0.04]" : ""}>
                <button type="button" onClick={() => setOpen(expanded ? null : e.seq)} className="flex w-full items-start gap-3 px-3 py-1.5 text-left hover:bg-raised">
                  <span className="tabular w-16 shrink-0 pt-px font-mono text-[11px] text-faint">{clock(e.at)}</span>
                  <span className="mt-1 h-3 w-1 shrink-0 rounded-[1px]" style={{ background: cat.hex }} title={cat.label} />
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(ev) => {
                      if (!e.agentId) return;
                      ev.stopPropagation();
                      onSelectAgent(selectedAgent === e.agentId ? null : e.agentId);
                    }}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" && e.agentId) {
                        ev.stopPropagation();
                        onSelectAgent(e.agentId);
                      }
                    }}
                    className={`w-28 shrink-0 truncate font-mono text-[11.5px] ${e.agentId ? "text-signal hover:underline" : "text-faint"}`}
                  >
                    {name(e.agentId)}
                  </span>
                  <span className={`min-w-0 flex-1 break-words text-[12.5px] ${bad ? "text-stop" : "text-ink/90"}`}>{describeEvent(e, name)}</span>
                  <span className="hidden shrink-0 font-mono text-[10.5px] text-faint md:inline">#{e.seq}</span>
                </button>
                {expanded && (
                  <div className="space-y-2 px-3 pb-3 pl-[7.5rem]">
                    <div className="font-mono text-[10.5px] text-faint">
                      {e.type} · run {e.exec.runId || "—"} · execution {e.exec.execId || "—"} · {new Date(e.at).toISOString()}
                    </div>
                    <JsonBlock value={e.data ?? {}} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {filtered.length > limit && (
        <button type="button" className="btn mt-3" onClick={() => setLimit((l) => l + PAGE)}>
          Show {Math.min(PAGE, filtered.length - limit)} older events
        </button>
      )}
    </div>
  );
}
