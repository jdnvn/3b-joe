import { useMemo, useState } from "react";
import { agentTone, ago, clock, dateTime, duration, tokens, usd } from "../lib/format";
import type { Agent, TranscriptPart, TranscriptRecord } from "../lib/types";
import type { TaskData } from "../lib/useMission";
import type { Act } from "./TaskView";
import { ConfirmButton, Dot, Empty, JsonBlock, Meter, SectionTitle, Stat } from "./ui";

export function AgentPanel({
  task,
  agentId,
  onSelect,
  transcript,
  act,
  busy,
  now,
}: {
  task: TaskData;
  agentId: string;
  onSelect: (id: string) => void;
  transcript: { agentId: string; records: TranscriptRecord[]; truncated: boolean } | null;
  act: Act;
  busy: boolean;
  now: number;
}) {
  const state = task.state;
  if (!state || state.order.length === 0) return <div className="p-5"><Empty>No agents yet.</Empty></div>;
  const agents = state.order.map((id) => state.agents[id]!).filter(Boolean);
  const agent = state.agents[agentId];

  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap gap-1.5">
        {agents.map((a) => {
          const t = agentTone(a.status);
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelect(a.id)}
              className={`flex items-center gap-1.5 rounded-[3px] border px-2 py-1 text-xs ${a.id === agentId ? "border-signal bg-raised text-ink" : "border-line text-dim hover:text-ink"}`}
            >
              <Dot className={t.dot} />
              {a.name}
              <span className="font-mono text-[10px] text-faint">{a.role}</span>
            </button>
          );
        })}
      </div>
      {!agent ? <Empty>Pick an agent to see its transcript, tool activity and permissions.</Empty> : <AgentDetail key={agent.id} agent={agent} task={task} transcript={transcript?.agentId === agent.id ? transcript : null} act={act} busy={busy} now={now} />}
    </div>
  );
}

function AgentDetail({ agent, task, transcript, act, busy, now }: { agent: Agent; task: TaskData; transcript: { records: TranscriptRecord[]; truncated: boolean } | null; act: Act; busy: boolean; now: number }) {
  const state = task.state!;
  const tone = agentTone(agent.status);
  const role = task.spec.catalog.roles[agent.role];
  const profile = task.spec.catalog.profiles[agent.profile];
  const parent = agent.parentId ? state.agents[agent.parentId] : null;
  const children = state.order.map((id) => state.agents[id]!).filter((a) => a?.parentId === agent.id);
  const jobs = state.jobs.filter((j) => j.agentId === agent.id).slice().reverse();
  const live = agent.status === "ready" || agent.status === "waiting";
  const name = (id: string) => state.agents[id]?.name ?? id;

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-5">
        <div className="panel corner p-4">
          <div className="flex flex-wrap items-start gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Dot className={tone.dot} pulse={agent.status === "ready" && state.status === "running"} />
                <h2 className="font-display text-xl font-bold tracking-wide">{agent.name}</h2>
                <span className="rounded-[2px] bg-raised px-1.5 font-mono text-[11px] text-signal">{role?.label ?? agent.role}</span>
                <span className={`font-mono text-[11px] ${tone.text}`}>{tone.label}</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-faint">
                {agent.id} · profile {profile?.label ?? agent.profile} · depth {agent.depth}
                {parent ? ` · reports to ${parent.name}` : " · coordinator"}
                {children.length ? ` · leads ${children.map((c) => c.name).join(", ")}` : ""}
              </div>
              {agent.persona && <p className="mt-2 text-[13px] italic text-dim">{agent.persona}</p>}
            </div>
            {live && (
              <ConfirmButton disabled={busy} onConfirm={() => act({ type: "stop_agent", taskId: task.spec.id, agentId: agent.id }, `Stop queued for ${agent.name}`)} confirmLabel="Confirm stop">
                Stop agent
              </ConfirmButton>
            )}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            <div>
              <div className="label-caps">Budget</div>
              <div className="tabular font-display text-lg font-semibold">
                {usd(agent.spentUsd)} <span className="text-sm text-faint">/ {usd(agent.budgetUsd)}</span>
              </div>
              <Meter spent={agent.spentUsd} total={agent.budgetUsd} className="mt-1" />
            </div>
            <Stat label="Turns" value={`${agent.turns} / ${task.spec.policy.maxTurnsPerAgent}`} sub={agent.lastTurnAt ? `last ${ago(agent.lastTurnAt, now)}` : "not started"} />
            <Stat label="Tokens" value={`${tokens(agent.usage.inputTokens)} / ${tokens(agent.usage.outputTokens)}`} sub={`in / out · ${tokens(agent.usage.cacheReadTokens)} cached`} />
            <Stat label="Lifetime" value={duration((agent.endedAt ?? now) - agent.createdAt)} sub={`since ${dateTime(agent.createdAt)}`} />
          </div>
          <div className="mt-4">
            <div className="label-caps mb-1">Assignment</div>
            <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink/90">{agent.assignment}</p>
          </div>
          {agent.result && (
            <div className="mt-3">
              <div className="label-caps mb-1">Result reported</div>
              <p className="whitespace-pre-wrap rounded-[3px] border border-go/30 bg-go/5 p-2 text-[13px] leading-relaxed">{agent.result}</p>
            </div>
          )}
          {agent.statusReason && <div className="mt-2 font-mono text-[11.5px] text-dim">status: {agent.statusReason}</div>}
          {agent.deferred.length > 0 && (
            <div className="mt-2 font-mono text-[11.5px] text-wait">
              waiting on {agent.deferred.map((d) => `${d.toolName} (${d.kind === "job" ? "Isolated Tool Runner" : d.kind === "approval" ? "owner approval" : "team"})`).join(", ")}
            </div>
          )}
        </div>

        <div>
          <SectionTitle right={transcript?.truncated ? <span className="text-xs text-warn">Showing the most recent part of a long transcript</span> : <span className="text-xs text-faint">Updates after each completed turn; tokens do not stream</span>}>
            Transcript
          </SectionTitle>
          {!transcript ? <Empty>Loading transcript…</Empty> : <Transcript records={transcript.records} />}
        </div>
      </div>

      <div className="space-y-5">
        <div className="panel p-4">
          <SectionTitle>Permissions</SectionTitle>
          <p className="mb-2 text-xs text-faint">
            Held tools are checked on every call. The ceiling is the most this agent could be granted: its profile ∩ its parent's tools ∩ the task's allowed tools.
          </p>
          <ul className="space-y-0.5">
            {agent.ceiling.map((t) => {
              const held = agent.tools.includes(t);
              const granted = agent.grants.includes(t);
              return (
                <li key={t} className="flex items-center gap-2 text-[12.5px]">
                  <span className={`font-mono text-[11px] ${held ? "text-go" : "text-faint"}`}>{held ? "●" : "○"}</span>
                  <span className={held ? "text-ink" : "text-faint"}>{task.spec.catalog.tools[t]?.label ?? t}</span>
                  {granted && <span className="font-mono text-[10px] text-signal">approved grant</span>}
                  <span className="ml-auto font-mono text-[10px] text-faint">{task.spec.catalog.tools[t]?.executor}</span>
                </li>
              );
            })}
          </ul>
          {agent.imported.length > 0 && <div className="mt-3 font-mono text-[11px] text-dim">Imported artifacts: {agent.imported.join(", ")}</div>}
        </div>

        <div className="panel p-4">
          <SectionTitle>Isolated Tool Runner activity</SectionTitle>
          {jobs.length === 0 ? (
            <p className="text-xs text-faint">{agent.hasWorkspace ? "No workspace tool calls recorded yet." : "This agent's profile has no workspace."}</p>
          ) : (
            <ul className="max-h-[32rem] space-y-1 overflow-y-auto">
              {jobs.map((j) => (
                <li key={j.id} className="rounded-[3px] border border-line bg-void/60 px-2 py-1.5">
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className={j.ok ? "text-go" : "text-stop"}>{j.ok ? "ok" : "fail"}</span>
                    <span className="text-ink">{j.tool}</span>
                    {j.exitCode !== undefined && <span className="text-faint">exit {j.exitCode}</span>}
                    {j.durationMs !== undefined && <span className="text-faint">{duration(j.durationMs)}</span>}
                    <span className="ml-auto text-faint">{clock(j.at)}</span>
                  </div>
                  <div className="mt-0.5 line-clamp-3 break-words font-mono text-[11px] text-dim">{j.summary}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {agent.inbox.length > 0 && (
          <div className="panel p-4">
            <SectionTitle>Unread inbox</SectionTitle>
            <ul className="space-y-2">
              {agent.inbox.map((m, i) => (
                <li key={i} className="text-[12.5px]">
                  <span className="font-mono text-[11px] text-signal">{m.from === "owner" ? "owner" : name(m.from)}</span> <span className="text-dim">{m.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function asParts(content: string | TranscriptPart[]): TranscriptPart[] {
  return typeof content === "string" ? [{ type: "text", text: content }] : content;
}

function resultValue(output: unknown): unknown {
  if (output && typeof output === "object" && "value" in (output as any)) return (output as any).value;
  return output;
}

function Transcript({ records }: { records: TranscriptRecord[] }) {
  const results = useMemo(() => {
    const m = new Map<string, unknown>();
    for (const r of records) {
      if (r.kind !== "message" || r.message.role !== "tool") continue;
      for (const p of asParts(r.message.content)) if (p.type === "tool-result") m.set((p as any).toolCallId, resultValue((p as any).output));
    }
    return m;
  }, [records]);
  const calls = useMemo(() => {
    const s = new Set<string>();
    for (const r of records) if (r.kind === "message" && r.message.role === "assistant") for (const p of asParts(r.message.content)) if (p.type === "tool-call") s.add((p as any).toolCallId);
    return s;
  }, [records]);

  if (records.length === 0) return <Empty>No transcript yet.</Empty>;
  return (
    <ol className="space-y-2">
      {records.map((r, i) => {
        if (r.kind === "usage")
          return (
            <li key={i} className="flex items-center gap-2 font-mono text-[10.5px] text-faint">
              <span className="h-px flex-1 bg-line" />
              turn {r.turn} · {tokens(r.usage.inputTokens)} in · {tokens(r.usage.outputTokens)} out · {tokens(r.usage.cacheReadTokens)} cached · {clock(r.at)}
              <span className="h-px flex-1 bg-line" />
            </li>
          );
        const { role, content } = r.message;
        const parts = asParts(content);
        if (role === "tool") {
          const orphans = parts.filter((p) => p.type === "tool-result" && !calls.has((p as any).toolCallId));
          if (!orphans.length) return null;
          return (
            <li key={i}>
              {orphans.map((p, j) => (
                <ToolBlock key={j} name={(p as any).toolName} input={undefined} result={resultValue((p as any).output)} hasResult />
              ))}
            </li>
          );
        }
        return (
          <li key={i} className={`rounded-[3px] border p-3 ${role === "assistant" ? "border-line bg-panel" : "border-line/60 bg-void/50"}`}>
            <div className="label-caps mb-1.5 flex items-center gap-2">
              <span className={role === "assistant" ? "!text-signal" : ""}>{role === "assistant" ? "agent" : role === "user" ? "runtime → agent" : role}</span>
              <span className="font-mono text-[10px] normal-case tracking-normal text-faint">{clock(r.at)}</span>
            </div>
            <div className="space-y-2">
              {parts.map((p, j) => {
                if (p.type === "text") return <LongText key={j} text={(p as any).text} />;
                if (p.type === "reasoning")
                  return (
                    <details key={j} className="text-xs text-faint">
                      <summary>Reasoning</summary>
                      <p className="mt-1 whitespace-pre-wrap">{(p as any).text}</p>
                    </details>
                  );
                if (p.type === "tool-call") {
                  const id = (p as any).toolCallId as string;
                  return <ToolBlock key={j} name={(p as any).toolName} input={(p as any).input} result={results.get(id)} hasResult={results.has(id)} />;
                }
                return null;
              })}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function LongText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 1600;
  return (
    <div className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink/90">
      {long && !open ? `${text.slice(0, 1600)}…` : text}
      {long && (
        <button type="button" className="ml-2 text-xs text-signal" onClick={() => setOpen((o) => !o)}>
          {open ? "Show less" : `Show all ${text.length.toLocaleString()} characters`}
        </button>
      )}
    </div>
  );
}

function ToolBlock({ name, input, result, hasResult }: { name: string; input: unknown; result: unknown; hasResult: boolean }) {
  const failed = !!result && typeof result === "object" && ("error" in (result as any) || (result as any).ok === false);
  const denied = failed && (result as any).error === "denied_by_policy";
  return (
    <details className={`rounded-[3px] border ${denied ? "border-stop/50" : failed ? "border-limit/40" : "border-line-strong"} bg-void/70`}>
      <summary className="flex items-center gap-2 px-2 py-1 font-mono text-[11.5px]">
        <span className="text-wait">⟶ {name}</span>
        <span className="min-w-0 flex-1 truncate text-faint">{input !== undefined ? JSON.stringify(input).slice(0, 140) : ""}</span>
        <span className={denied ? "text-stop" : failed ? "text-limit" : hasResult ? "text-go" : "text-warn"}>{denied ? "denied" : failed ? "error" : hasResult ? "done" : "pending"}</span>
      </summary>
      <div className="space-y-2 border-t border-line p-2">
        {input !== undefined && (
          <div>
            <div className="label-caps mb-1">Input</div>
            <JsonBlock value={input} />
          </div>
        )}
        {hasResult && (
          <div>
            <div className="label-caps mb-1">Result</div>
            <JsonBlock value={result} max={8000} />
          </div>
        )}
      </div>
    </details>
  );
}
