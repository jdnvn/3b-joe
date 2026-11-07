import { useState } from "react";
import { dateTime, duration, taskTone, tokens, usd } from "../lib/format";
import type { Capability, Catalog } from "../lib/types";
import { TERMINAL } from "../lib/types";
import type { UrlState } from "../lib/url";
import type { TaskData } from "../lib/useMission";
import { AgentPanel } from "./AgentPanel";
import { Approvals } from "./Approvals";
import { Artifacts } from "./Artifacts";
import { OrgView } from "./OrgView";
import { PolicyView } from "./PolicyView";
import { Timeline } from "./Timeline";
import { ConfirmButton, Dot, Meter, Stat } from "./ui";
import type { TranscriptRecord } from "../lib/types";

export type Act = (body: Record<string, unknown>, done?: string) => Promise<boolean>;

const TABS: [UrlState["tab"], string][] = [
  ["org", "Organization"],
  ["timeline", "Timeline"],
  ["agent", "Agent"],
  ["artifacts", "Artifacts"],
  ["approvals", "Approvals"],
  ["policy", "Policy"],
];

export function TaskView({
  task,
  now,
  url,
  setUrl,
  act,
  busy,
  capabilities,
  catalog,
  transcript,
}: {
  task: TaskData;
  now: number;
  url: UrlState;
  setUrl: (p: Partial<UrlState>, o?: { push?: boolean }) => void;
  act: Act;
  busy: boolean;
  capabilities: Capability[];
  catalog: Catalog;
  transcript: { agentId: string; records: TranscriptRecord[]; truncated: boolean } | null;
}) {
  const { spec, state, liveness } = task;
  const status = state?.status ?? "queued";
  const tone = taskTone(status);
  const terminal = TERMINAL.includes(status);
  const agents = state ? state.order.map((id) => state.agents[id]!).filter(Boolean) : [];
  const active = agents.filter((a) => a.status === "ready" || a.status === "waiting").length;
  const pendingApprovals = (state?.approvals ?? []).filter((a) => a.status === "pending").length;
  const deadlineLeft = spec.policy.deadlineAt - now;
  const pol = spec.policy;
  const live = status === "running" || status === "waiting";

  const id = spec.id;
  const selectAgent = (agentId: string | null) => setUrl(agentId ? { agent: agentId } : { agent: "" }, { push: false });

  // Caveats that apply to this view, composed into one banner.
  const caveats: { tone: "stop" | "warn" | "info"; text: string }[] = [];
  if (task.halt?.action === "halt" && !terminal) caveats.push({ tone: "stop", text: "A global halt is in effect. This task stops at its next tick." });
  if (liveness.stalled) caveats.push({ tone: "stop", text: `Stalled: ${liveness.note ?? "no scheduler activity"}` });
  else if (liveness.recoverable && !terminal && state) caveats.push({ tone: "warn", text: liveness.note ?? "No scheduler chain holds this task. Recover restarts it." });
  if (!state) caveats.push({ tone: "info", text: liveness.note ?? "Queued: waiting for the scheduler to pick up the task." });
  if (task.pendingCommands.length)
    caveats.push({
      tone: "info",
      text: `${task.pendingCommands.length} command${task.pendingCommands.length > 1 ? "s" : ""} queued (${task.pendingCommands.map((c) => c.type).join(", ")}): applied at the next tick. In-flight model requests and tool batches finish first.`,
    });
  if (task.eventsTruncated) caveats.push({ tone: "info", text: "Older events are not shown: the timeline starts from the most recent part of the history." });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line bg-hull/50 px-5 pb-0 pt-4">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 font-mono text-[11px] text-faint">
              <span>{spec.id}</span>
              <span>·</span>
              <span>{spec.kind}</span>
              <span>·</span>
              <span>created {dateTime(spec.createdAt)}</span>
            </div>
            <h1 className="mt-1 truncate font-display text-[22px] font-bold leading-tight tracking-wide" title={spec.title}>
              {spec.title}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 font-display text-[12px] font-semibold uppercase tracking-[0.12em] ${tone.text}`}>
                <Dot className={tone.dot} pulse={live} />
                {tone.label}
              </span>
              {state?.paused && status !== "paused" && <span className="font-mono text-[11px] text-warn">pause requested</span>}
              {state?.statusReason && <span className="max-w-xl truncate text-xs text-dim">— {state.statusReason}</span>}
            </div>
          </div>
          <Controls id={id} status={status} paused={!!state?.paused} liveness={liveness} hasState={!!state} act={act} busy={busy} terminal={terminal} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 pb-4 md:grid-cols-5">
          <div className="col-span-2 min-w-0">
            <div className="flex items-baseline justify-between">
              <span className="label-caps">Task budget</span>
              <span className="tabular font-mono text-[11px] text-faint">{state?.reservedUsd ? `${usd(state.reservedUsd)} reserved in flight` : "nothing in flight"}</span>
            </div>
            <div className="tabular mt-0.5 font-display text-lg font-semibold leading-tight">
              {usd(state?.spentUsd ?? 0)} <span className="text-sm text-faint">of {usd(pol.budgetUsd)}</span>
            </div>
            <Meter className="mt-1.5" spent={state?.spentUsd ?? 0} reserved={state?.reservedUsd ?? 0} total={pol.budgetUsd} />
          </div>
          <Stat
            label="Agents"
            value={
              <>
                {active} <span className="text-sm text-faint">active · {agents.length}/{pol.maxInstances}</span>
              </>
            }
            sub={`≤${pol.maxConcurrentAgents} concurrent · depth ${pol.maxDepth}`}
          />
          <Stat label="Tokens" value={tokens(state?.usage?.totalTokens)} sub={`${tokens(state?.usage?.cacheReadTokens)} cache read`} />
          <Stat
            label="Deadline"
            value={terminal ? "—" : deadlineLeft > 0 ? duration(deadlineLeft) : "passed"}
            sub={terminal && state?.endedAt && state.startedAt ? `ran ${duration(state.endedAt - state.startedAt)}` : new Date(pol.deadlineAt).toLocaleTimeString()}
            className={!terminal && deadlineLeft < 120000 ? "[&_.font-display]:text-stop" : ""}
          />
        </div>

        {caveats.length > 0 && (
          <div className="mb-3 space-y-1">
            {caveats.map((c, i) => (
              <div
                key={i}
                className={`rounded-[3px] border px-3 py-1.5 text-[12.5px] ${c.tone === "stop" ? "hazard border-stop/40 text-stop" : c.tone === "warn" ? "border-warn/40 bg-warn/5 text-warn" : "border-line bg-panel text-dim"}`}
              >
                {c.text}
              </div>
            ))}
          </div>
        )}

        <nav className="-mb-px flex gap-1 overflow-x-auto" role="tablist">
          {TABS.map(([t, label]) => (
            <button
              key={t}
              role="tab"
              aria-selected={url.tab === t}
              type="button"
              onClick={() => setUrl({ tab: t })}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2 font-display text-[12px] font-semibold uppercase tracking-[0.12em] ${url.tab === t ? "border-signal text-ink" : "border-transparent text-faint hover:text-dim"}`}
            >
              {label}
              {t === "approvals" && pendingApprovals > 0 && <span className="rounded-[2px] bg-signal px-1 font-mono text-[10px] text-void">{pendingApprovals}</span>}
              {t === "artifacts" && (state?.artifacts.length ?? 0) > 0 && <span className="font-mono text-[10px] text-faint">{state!.artifacts.length}</span>}
              {t === "agent" && url.agent && state?.agents[url.agent] && <span className="max-w-28 truncate font-mono text-[10px] normal-case tracking-normal text-signal">{state.agents[url.agent]!.name}</span>}
            </button>
          ))}
        </nav>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {url.tab === "org" && (
          <OrgView task={task} now={now} selected={url.agent} onSelect={selectAgent} onOpen={(a) => setUrl({ agent: a, tab: "agent" })} onArtifact={(a) => setUrl({ tab: "artifacts", artifact: a })} />
        )}
        {url.tab === "timeline" && <Timeline task={task} selectedAgent={url.agent} onSelectAgent={selectAgent} show={url.show} setShow={(s) => setUrl({ show: s }, { push: false })} />}
        {url.tab === "agent" && <AgentPanel task={task} agentId={url.agent} onSelect={(a) => setUrl({ agent: a }, { push: false })} transcript={transcript} act={act} busy={busy} now={now} />}
        {url.tab === "artifacts" && <Artifacts task={task} selected={url.artifact} onSelect={(a) => setUrl({ artifact: a }, { push: false })} agentFilter={url.agent} onClearAgent={() => selectAgent(null)} />}
        {url.tab === "approvals" && <Approvals task={task} act={act} busy={busy} now={now} catalog={catalog} />}
        {url.tab === "policy" && <PolicyView spec={spec} capabilities={capabilities} />}
      </div>
    </div>
  );
}

function Controls({
  id,
  status,
  paused,
  liveness,
  hasState,
  act,
  busy,
  terminal,
}: {
  id: string;
  status: string;
  paused: boolean;
  liveness: TaskData["liveness"];
  hasState: boolean;
  act: Act;
  busy: boolean;
  terminal: boolean;
}) {
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(false);
  const canRecover = !terminal && (liveness.recoverable || liveness.stalled || !hasState);
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        {!terminal &&
          (paused || status === "paused" || status === "halted" ? (
            <button type="button" className="btn" disabled={busy} onClick={() => act({ type: "resume", taskId: id }, "Resume queued")}>
              Resume
            </button>
          ) : (
            <button type="button" className="btn" disabled={busy} onClick={() => act({ type: "pause", taskId: id }, "Pause queued: applies at the next tick")}>
              Pause
            </button>
          ))}
        {canRecover && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            title="Wake the scheduler. If the previous chain's lease expired, a new chain takes over and charges its unreported reservations in full."
            onClick={() => act({ type: "recover", taskId: id }, "Recover queued")}
          >
            Recover
          </button>
        )}
        <button type="button" className="btn" disabled={busy} onClick={() => setOpen((o) => !o)} title="Send a message to the coordinator. A completed task reopens for a follow-up if deadline and budget allow.">
          Message
        </button>
        {!terminal && (
          <ConfirmButton disabled={busy} onConfirm={() => act({ type: "cancel", taskId: id }, "Cancel queued: no new work starts after the next tick")} confirmLabel="Confirm cancel">
            Cancel task
          </ConfirmButton>
        )}
      </div>
      {open && (
        <form
          className="flex w-[min(28rem,80vw)] gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!msg.trim()) return;
            if (await act({ type: "message", taskId: id, text: msg.trim() }, "Message queued for the coordinator")) {
              setMsg("");
              setOpen(false);
            }
          }}
        >
          <input className="field" autoFocus value={msg} maxLength={8000} onChange={(e) => setMsg(e.target.value)} placeholder="Message to the coordinator…" />
          <button className="btn btn-primary" disabled={busy || !msg.trim()}>
            Send
          </button>
        </form>
      )}
      <span className="font-mono text-[10.5px] text-faint">Controls are cooperative: applied at the next tick, never mid-request.</span>
    </div>
  );
}
