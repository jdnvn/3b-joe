import { ago, taskTone, usd } from "../lib/format";
import type { Halt, Overview, TaskSummary } from "../lib/types";
import { TERMINAL } from "../lib/types";
import type { UrlState } from "../lib/url";
import { ConfirmButton, Dot, Meter } from "./ui";

export function TopBar({
  overview,
  lastOk,
  error,
  now,
  url,
  setUrl,
  onHalt,
  onRelease,
  busy,
}: {
  overview: Overview | null;
  lastOk: number;
  error: string | null;
  now: number;
  url: UrlState;
  setUrl: (p: Partial<UrlState>) => void;
  onHalt: () => void;
  onRelease: () => void;
  busy: boolean;
}) {
  const halted = overview?.halt?.action === "halt";
  const stale = lastOk > 0 && now - lastOk > 20000;
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-void/90 backdrop-blur">
      <div className="flex h-12 items-center gap-4 px-4">
        <button type="button" onClick={() => setUrl({ page: "task" })} className="flex items-center gap-2.5" aria-label="Mission Control home">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <rect x="1" y="1" width="20" height="20" fill="none" stroke="#ffb21a" strokeWidth="1.5" />
            <circle cx="11" cy="11" r="4" fill="none" stroke="#ffb21a" strokeWidth="1.5" />
            <path d="M11 1v5M11 16v5M1 11h5M16 11h5" stroke="#ffb21a" strokeWidth="1.5" />
          </svg>
          <span className="font-display text-[15px] font-bold uppercase tracking-[0.18em] text-ink">
            Mission<span className="text-signal">/</span>Control
          </span>
        </button>
        <nav className="ml-2 flex items-center gap-1">
          {(
            [
              ["task", "Tasks"],
              ["new", "New task"],
              ["capabilities", "Capabilities"],
            ] as const
          ).map(([page, label]) => (
            <button
              key={page}
              type="button"
              onClick={() => setUrl({ page })}
              className={`rounded-[3px] px-2.5 py-1 font-display text-[12px] font-semibold uppercase tracking-[0.1em] ${url.page === page ? "bg-raised text-signal" : "text-dim hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className={`flex items-center gap-1.5 font-mono text-[11px] ${error || stale ? "text-stop" : "text-faint"}`} title={error ?? undefined}>
            <Dot className={error || stale ? "bg-stop" : "bg-go"} pulse={!error && !stale} />
            {error ? "Connection problem" : lastOk ? `Synced ${ago(lastOk, now)}` : "Connecting…"}
          </span>
          {overview && <span className="hidden font-mono text-[11px] text-faint md:inline">{overview.me}</span>}
          {halted ? (
            <button type="button" className="btn" onClick={onRelease} disabled={busy} title="Lift the global halt. Halted tasks stay halted until their owner presses Resume.">
              Release halt
            </button>
          ) : (
            <ConfirmButton onConfirm={onHalt} disabled={busy || !overview} confirmLabel="Confirm halt all" title="Stop every task in this space at its next tick (cooperative)">
              Halt all
            </ConfirmButton>
          )}
        </div>
      </div>
      {halted && <HaltBanner halt={overview!.halt} now={now} />}
    </header>
  );
}

function HaltBanner({ halt, now }: { halt: Halt; now: number }) {
  if (!halt) return null;
  return (
    <div className="hazard border-t border-stop/40 px-4 py-1.5 font-mono text-[12px] text-stop">
      GLOBAL HALT in effect since {ago(halt.at, now)} (by {halt.by}). Every task stops at its next tick; in-flight model requests and commands finish first. Release lifts it; halted
      tasks then need Resume.
    </div>
  );
}

export function TaskRail({
  tasks,
  selected,
  filter,
  now,
  onSelect,
  onFilter,
}: {
  tasks: TaskSummary[];
  selected: string;
  filter: UrlState["filter"];
  now: number;
  onSelect: (id: string) => void;
  onFilter: (f: UrlState["filter"]) => void;
}) {
  const shown = tasks.filter((t) => (filter === "all" ? true : filter === "active" ? !TERMINAL.includes(t.status) : TERMINAL.includes(t.status)));
  const counts = {
    all: tasks.length,
    active: tasks.filter((t) => !TERMINAL.includes(t.status)).length,
    done: tasks.filter((t) => TERMINAL.includes(t.status)).length,
  };
  return (
    <aside className="flex min-h-0 flex-col border-r border-line bg-hull/70">
      <div className="flex items-center gap-1 border-b border-line px-3 py-2">
        {(["all", "active", "done"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onFilter(f)}
            className={`rounded-[3px] px-2 py-0.5 font-display text-[11px] font-semibold uppercase tracking-[0.1em] ${filter === f ? "bg-raised text-ink" : "text-faint hover:text-dim"}`}
          >
            {f} <span className="tabular text-faint">{counts[f]}</span>
          </button>
        ))}
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {shown.length === 0 && <li className="px-4 py-6 text-sm text-faint">{tasks.length ? "No tasks match this filter." : "No tasks yet. Start one from New task."}</li>}
        {shown.map((t) => {
          const tone = taskTone(t.status);
          const live = t.status === "running" || t.status === "waiting";
          return (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => onSelect(t.id)}
                className={`block w-full border-b border-line/60 px-3 py-2.5 text-left transition-colors ${selected === t.id ? "bg-raised shadow-[inset_2px_0_0_var(--color-signal)]" : "hover:bg-panel"}`}
              >
                <div className="flex items-center gap-2">
                  <Dot className={tone.dot} pulse={live} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink">{t.title}</span>
                  {t.pendingApprovals > 0 && (
                    <span className="rounded-[2px] bg-signal px-1 font-mono text-[10px] font-semibold text-void" title="Pending approvals">
                      {t.pendingApprovals}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-faint">
                  <span className={tone.text}>{tone.label}</span>
                  {t.stalled && <span className="text-stop">stalled</span>}
                  <span>·</span>
                  <span>{t.kind}</span>
                  <span>·</span>
                  <span>
                    {t.activeAgents}/{t.agents} agents
                  </span>
                  <span className="ml-auto">{ago(t.updatedAt, now)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <Meter spent={t.spentUsd} reserved={t.reservedUsd} total={t.budgetUsd} height={3} />
                  <span className="tabular shrink-0 font-mono text-[10.5px] text-dim">
                    {usd(t.spentUsd)}/{usd(t.budgetUsd, 0)}
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
