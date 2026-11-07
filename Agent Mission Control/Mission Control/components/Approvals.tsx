import { useState } from "react";
import { ago, dateTime, usd } from "../lib/format";
import type { Approval, Catalog } from "../lib/types";
import type { TaskData } from "../lib/useMission";
import type { Act } from "./TaskView";
import { Empty, SectionTitle } from "./ui";

const KIND: Record<string, string> = { tool: "Extra tool", budget: "More budget", question: "Question", external: "External action" };

export function Approvals({ task, act, busy, now, catalog }: { task: TaskData; act: Act; busy: boolean; now: number; catalog: Catalog }) {
  const state = task.state;
  const approvals = state?.approvals ?? [];
  const pending = approvals.filter((a) => a.status === "pending");
  const history = approvals.filter((a) => a.status !== "pending").reverse();
  const queuedDecisions = new Set(task.pendingCommands.filter((c) => c.type === "decide").map((c) => (c as any).approvalId));
  const name = (id: string) => state?.agents[id]?.name ?? id;
  const unavailable = catalog.unavailableActions ?? [];

  return (
    <div className="grid gap-5 p-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <div>
          <SectionTitle>Waiting for you</SectionTitle>
          {pending.length === 0 ? (
            <Empty>No pending approvals. Agents ask here for extra tools, more budget, or an answer to a question.</Empty>
          ) : (
            <ul className="space-y-3">
              {pending.map((a) => (
                <PendingCard key={a.id} ap={a} agentName={name(a.agentId)} act={act} busy={busy} taskId={task.spec.id} queued={queuedDecisions.has(a.id)} now={now} task={task} />
              ))}
            </ul>
          )}
        </div>
        <div>
          <SectionTitle>History</SectionTitle>
          {history.length === 0 ? (
            <p className="text-xs text-faint">No decisions yet.</p>
          ) : (
            <ul className="panel divide-y divide-line/60">
              {history.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-[12.5px]">
                  <span className={`font-mono text-[11px] uppercase ${a.status === "approved" ? "text-go" : "text-stop"}`}>{a.status}</span>
                  <span className="text-dim">{KIND[a.kind] ?? a.kind}</span>
                  <span className="font-mono text-[11px] text-signal">{name(a.agentId)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink/80">{describe(a)}</span>
                  <span className="font-mono text-[10.5px] text-faint">
                    {a.decidedBy} · {a.decidedAt ? dateTime(a.decidedAt) : ""}
                  </span>
                  {a.answer && <div className="w-full pl-2 text-xs text-dim">“{a.answer}”</div>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <aside className="space-y-4">
        <div className="panel p-4">
          <SectionTitle>What approvals can do</SectionTitle>
          <ul className="space-y-2 text-[12.5px] text-dim">
            {Object.entries(catalog.approvalCapabilities ?? {}).map(([k, v]) => (
              <li key={k}>
                <span className="font-mono text-[11px] text-signal">{KIND[k] ?? k}</span> — {v}
              </li>
            ))}
            <li>
              <span className="font-mono text-[11px] text-signal">Question</span> — Your answer is returned to the agent as the tool result.
            </li>
          </ul>
          <p className="mt-3 text-xs text-faint">Approvals can never add a tool outside the task's tool ceiling or raise budgets past the hard limits; those checks run in code.</p>
        </div>
        <div className="panel p-4">
          <SectionTitle>Refused automatically</SectionTitle>
          <ul className="space-y-2">
            {unavailable.map((u) => (
              <li key={u.id} className="text-[12.5px]">
                <span className="text-stop line-through decoration-stop/50">{u.label}</span>
                <div className="text-xs text-faint">{u.reason}</div>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

function describe(a: Approval): string {
  if (a.kind === "tool") return `Grant ${String(a.request.tool)} — ${a.justification}`;
  if (a.kind === "budget") return `Add ${usd(Number(a.request.amountUsd ?? 0))} — ${a.justification}`;
  if (a.kind === "question") return String(a.request.question ?? a.justification);
  return a.justification;
}

function PendingCard({ ap, agentName, act, busy, taskId, queued, now, task }: { ap: Approval; agentName: string; act: Act; busy: boolean; taskId: string; queued: boolean; now: number; task: TaskData }) {
  const [answer, setAnswer] = useState("");
  const question = ap.kind === "question";
  const agent = task.state?.agents[ap.agentId];
  const decide = (decision: "approve" | "deny") =>
    act({ type: "decide", taskId, approvalId: ap.id, decision, answer: answer.trim() || undefined }, decision === "approve" ? "Approval queued" : "Denial queued");
  return (
    <li className="panel corner border-signal/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-[2px] bg-signal px-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-void">{KIND[ap.kind] ?? ap.kind}</span>
        <span className="font-mono text-[12px] text-signal">{agentName}</span>
        <span className="font-mono text-[11px] text-faint">
          {ap.id} · {ago(ap.createdAt, now)}
        </span>
      </div>
      {question ? (
        <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed">{String(ap.request.question ?? ap.justification)}</p>
      ) : (
        <>
          <p className="mt-2 text-[14px]">
            {ap.kind === "tool" && (
              <>
                Grant <span className="font-mono text-signal">{String(ap.request.tool)}</span> ({task.spec.catalog.tools[String(ap.request.tool)]?.description ?? "tool"})
              </>
            )}
            {ap.kind === "budget" && (
              <>
                Raise budget by <span className="font-mono text-signal">{usd(Number(ap.request.amountUsd ?? 0))}</span>
                {agent && (
                  <span className="text-dim">
                    {" "}
                    (now {usd(agent.spentUsd)} of {usd(agent.budgetUsd)}; capped at {usd(task.spec.catalog.hardLimits.agentBudgetUsd)} per agent and by the task budget)
                  </span>
                )}
              </>
            )}
          </p>
          <p className="mt-1 whitespace-pre-wrap text-[13px] text-dim">Justification: {ap.justification}</p>
        </>
      )}
      <textarea
        className="field mt-3 min-h-16"
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        maxLength={4000}
        placeholder={question ? "Your answer (returned to the agent)" : "Optional note to the agent"}
      />
      <div className="mt-2 flex items-center gap-2">
        <button type="button" className="btn btn-primary" disabled={busy || queued || (question && !answer.trim())} onClick={() => decide("approve")}>
          {question ? "Send answer" : "Approve"}
        </button>
        <button type="button" className="btn btn-danger" disabled={busy || queued} onClick={() => decide("deny")}>
          {question ? "Decline" : "Deny"}
        </button>
        {queued && <span className="text-xs text-wait">Decision queued; applied at the next tick.</span>}
      </div>
    </li>
  );
}
