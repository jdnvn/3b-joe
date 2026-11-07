// One execution of the Team Runtime = one tick of one task's scheduler chain.
//
// A chain is a sequence of executions linked through the step's self-loop (and
// through the Isolated Tool Runner for deferred tools). Exactly one chain may
// own a task: every tick rewrites tasks/<id>/state.json, so a rival chain that
// started from the same version fails to publish (volume conflict) and its
// changes — including any model spend — are discarded, while the chain whose
// lease matches carries on. Each tick:
//   1. checks the lease, then applies owner commands, global halts and the deadline
//   2. ingests an Isolated Tool Runner result, approvals and finished waits
//   3. dispatches at most one pending tool batch (after a fresh policy check), or
//   4. runs the agents reserved by the previous tick — one model request each —
//      and reserves the next round within budget and concurrency limits
import type { AgentEvent } from "../runtime/events";
import { runAgent } from "../runtime/loop";
import { addUsage, emptyUsage } from "../runtime/transcript";
import { agentRemainingUsd, checkTool, costUsd, descendants, isAgentActive, reservationUsd, taskBlocksWork, taskRemainingUsd } from "./policy";
import { initialMessage, systemPrompt } from "./prompts";
import {
  appendToolResult,
  createCoordinator,
  notifyParent,
  pendingToolCalls,
  readArtifactText,
  shortId,
  stopAgents,
  transcriptBytes,
} from "./registry";
import { EventLog, execRef, latestHalt, listCommands, paths, readSpec, readState, safeId, writeJson, writeText } from "./store";
import { buildTools, DEFERRED } from "./tools";
import type { AgentInstance, Approval, Batch, Command, TaskSpec, TaskState } from "./types";
import { TERMINAL } from "./types";

const LEASE_MS = 7 * 60_000;
const MAX_STDIN = 40 * 1024 * 1024;
const TOOL_RUNNER_ATTEMPTS = 2;

type Input =
  | { type: "kick"; taskId: string }
  | { type: "amc-tick"; taskId: string; chainId: string; seq: number }
  | {
      type: "amc-exec-result";
      taskId: string;
      chainId: string;
      seq: number;
      batchId: string;
      agentId: string;
      results: { toolCallId: string; ok: boolean; output: Record<string, unknown>; exitCode?: number; durationMs?: number }[];
      workspace?: string | null;
      probe?: { netNamespace: boolean; privilegeDrop: boolean; processKill: boolean; execId: string };
    };

export function parseInput(raw: string): Input | null {
  if (raw.length > MAX_STDIN) throw new Error("input too large");
  let text = raw.trim();
  if (/^HTTP\/\d/.test(text)) {
    const sep = text.match(/\r?\n\r?\n/);
    text = sep ? text.slice(sep.index! + sep[0].length) : "";
  }
  if (!text) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const kick = parsed.kick as { taskId?: unknown } | undefined;
  if (kick && typeof kick.taskId === "string") return { type: "kick", taskId: kick.taskId };
  if (parsed.type === "amc-tick" || parsed.type === "amc-exec-result") return parsed as unknown as Input;
  return null;
}

function initState(spec: TaskSpec): TaskState {
  return {
    taskId: spec.id,
    spec,
    status: "queued",
    createdAt: spec.createdAt,
    updatedAt: Date.now(),
    lease: null,
    ticks: 0,
    eventSeq: 0,
    processedCommands: [],
    halted: false,
    paused: false,
    spentUsd: 0,
    reservedUsd: 0,
    reservations: [],
    usage: emptyUsage(),
    agents: {},
    order: [],
    batches: [],
    jobs: [],
    approvals: [],
    artifacts: [],
    reviews: [],
    finals: [],
  };
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
const transcript = (state: TaskState, id: string) => paths.transcript(state.taskId, id);
const allAgents = (state: TaskState) => state.order.map((id) => state.agents[id]!);

function syncReserved(state: TaskState) {
  state.reservedUsd = state.reservations.reduce((s, r) => s + r.usd, 0);
}

function chargeUnreconciled(state: TaskState, log: EventLog) {
  for (const r of state.reservations) {
    const a = state.agents[r.agentId];
    if (a) a.spentUsd += r.usd;
    state.spentUsd += r.usd;
    log.add("budget.charged_unreconciled", { usd: r.usd, reason: "previous execution ended without reporting; reservation charged in full" }, r.agentId);
  }
  state.reservations = [];
  syncReserved(state);
}

function finishTask(state: TaskState, log: EventLog, status: TaskState["status"], reason: string) {
  if (TERMINAL.includes(state.status) && state.status !== status) return;
  state.status = status;
  state.statusReason = reason;
  state.endedAt = Date.now();
  stopAgents(state, log, state.order, reason, status === "budget_exhausted" ? "budget_exhausted" : "stopped");
  for (const ap of state.approvals) if (ap.status === "pending") ap.status = "expired";
  state.batches = [];
  state.reservations = [];
  syncReserved(state);
  log.add("task.status", { status, reason });
}

async function resolveDeferred(state: TaskState, agent: AgentInstance, toolCallId: string, value: unknown) {
  const d = agent.deferred.find((x) => x.toolCallId === toolCallId);
  if (!d) return;
  await appendToolResult(transcript(state, agent.id), d.toolCallId, d.toolName, value);
  agent.deferred = agent.deferred.filter((x) => x.toolCallId !== toolCallId);
  if (agent.deferred.length === 0 && agent.status === "waiting") {
    agent.status = "ready";
    agent.statusReason = undefined;
    agent.needsContinue = true;
  }
}

async function applyCommands(state: TaskState, log: EventLog) {
  const halt = await latestHalt();
  if (halt && halt.id !== state.lastHaltId) {
    state.lastHaltId = halt.id;
    state.halted = halt.action === "halt";
    log.add(state.halted ? "control.halted" : "control.released", { by: halt.by, scope: "all tasks" });
  }
  const seen = new Set(state.processedCommands);
  for (const cmd of await listCommands(state.taskId)) {
    if (seen.has(cmd.id)) continue;
    state.processedCommands.push(cmd.id);
    if (cmd.by !== state.spec.owner) {
      log.add("command.rejected", { id: cmd.id, type: cmd.type, reason: "not the task owner" });
      continue;
    }
    await applyCommand(state, log, cmd);
  }
}

async function applyCommand(state: TaskState, log: EventLog, cmd: Command) {
  const terminal = TERMINAL.includes(state.status);
  const record = (extra: Record<string, unknown> = {}) => log.add("command.applied", { id: cmd.id, type: cmd.type, by: cmd.by, ...extra });
  switch (cmd.type) {
    case "create":
    case "recover":
      record();
      return;
    case "pause":
      if (!terminal) state.paused = true;
      record();
      return;
    case "resume":
      state.paused = false;
      record();
      return;
    case "cancel":
      record();
      if (!terminal) finishTask(state, log, "cancelled", `cancelled by ${cmd.by}`);
      return;
    case "stop_agent": {
      const id = String(cmd.agentId ?? "");
      const agent = state.agents[id];
      record({ agentId: id });
      if (!agent) return;
      if (!agent.parentId) {
        if (!terminal) finishTask(state, log, "cancelled", `coordinator shut down by ${cmd.by}`);
        return;
      }
      stopAgents(state, log, [...descendants(state, id), id], `shut down by ${cmd.by}`);
      return;
    }
    case "message": {
      const text = clip(String(cmd.text ?? ""), 8000);
      const coord = allAgents(state).find((a) => !a.parentId);
      record();
      if (!coord || !text) return;
      if (state.status === "completed" || state.status === "completed_unverified") {
        if (Date.now() < state.spec.policy.deadlineAt && taskRemainingUsd(state) > 0.05) {
          state.status = "running";
          state.statusReason = "follow-up from owner";
          state.endedAt = undefined;
          coord.status = "ready";
          coord.statusReason = "follow-up";
          coord.nudges = 0;
          log.add("task.status", { status: "running", reason: "owner follow-up reopened the task" });
        } else {
          log.add("command.rejected", { id: cmd.id, reason: "deadline or budget leaves no room for a follow-up" });
          return;
        }
      } else if (terminal) return;
      coord.inbox.push({ from: "owner", text: `Message from the task owner:\n${text}`, at: Date.now() });
      return;
    }
    case "decide": {
      const ap = state.approvals.find((a) => a.id === cmd.approvalId);
      const approve = cmd.decision === "approve";
      if (!ap || ap.status !== "pending") {
        log.add("command.rejected", { id: cmd.id, reason: "approval is not pending" });
        return;
      }
      ap.status = approve ? "approved" : "denied";
      ap.decidedAt = Date.now();
      ap.decidedBy = cmd.by;
      ap.answer = typeof cmd.answer === "string" ? clip(cmd.answer, 4000) : undefined;
      const agent = state.agents[ap.agentId];
      let result: Record<string, unknown> = { approvalId: ap.id, decision: ap.status, note: ap.answer };
      if (agent && approve && ap.kind === "tool") {
        const t = String(ap.request.tool);
        if (state.spec.policy.allowedTools.includes(t) && !agent.grants.includes(t)) agent.grants.push(t);
        result = { ...result, granted: t };
      }
      if (agent && approve && ap.kind === "budget") {
        const cap = state.spec.catalog.hardLimits.agentBudgetUsd ?? agent.budgetUsd;
        const before = agent.budgetUsd;
        agent.budgetUsd = Math.min(cap, agent.budgetUsd + Number(ap.request.amountUsd ?? 0));
        result = { ...result, budgetUsd: agent.budgetUsd, note: `${ap.answer ?? ""} Budget ${before.toFixed(2)} → ${agent.budgetUsd.toFixed(2)} (task budget still applies).`.trim() };
      }
      if (ap.kind === "question") result = { approvalId: ap.id, answer: ap.answer ?? (approve ? "Approved without comment." : "The owner declined to answer.") };
      log.add("approval.decided", { approvalId: ap.id, kind: ap.kind, decision: ap.status, by: cmd.by }, ap.agentId);
      record({ approvalId: ap.id });
      if (agent) await resolveDeferred(state, agent, ap.toolCallId, result);
      return;
    }
    default:
      log.add("command.rejected", { id: cmd.id, reason: `unknown command ${cmd.type}` });
  }
}

async function ingestExecResult(state: TaskState, log: EventLog, input: Extract<Input, { type: "amc-exec-result" }>) {
  const batch = state.batches.find((b) => b.id === input.batchId);
  if (!batch || batch.agentId !== input.agentId || !batch.dispatchedAt) {
    log.add("tool_runner.ignored", { batchId: input.batchId, reason: "no matching dispatched batch (agent stopped or result stale)" });
    return;
  }
  state.batches = state.batches.filter((b) => b.id !== batch.id);
  const agent = state.agents[batch.agentId];
  if (input.probe) state.probe = { at: Date.now(), ...input.probe };
  if (!agent || !isAgentActive(agent)) return;
  if (typeof input.workspace === "string" && input.workspace.length > 0) {
    await writeText(paths.workspace(state.taskId, agent.id), Buffer.from(input.workspace, "base64"));
  }
  const byId = new Map((input.results ?? []).map((r) => [r.toolCallId, r]));
  for (const call of batch.calls) {
    const r = byId.get(call.toolCallId);
    let output: Record<string, unknown> = r ? { ...r.output } : { error: "the isolated tool runner returned no result for this call" };
    const ok = !!r?.ok;
    if (ok && call.tool === "import_artifact") agent.imported.push(String(call.input.artifactId));
    if (ok && call.tool === "export_artifact" && typeof output.content === "string") {
      const id = shortId("art");
      const content = output.content as string;
      await writeText(paths.artifact(state.taskId, id), content);
      state.artifacts.push({
        id,
        agentId: agent.id,
        kind: call.input.kind === "document" ? "document" : "patch",
        title: clip(String(call.input.title ?? "Untitled"), 160),
        description: clip(String(call.input.description ?? ""), 2000),
        bytes: content.length,
        files: Array.isArray(output.files) ? (output.files as string[]).slice(0, 200) : [],
        basedOn: [...new Set(agent.imported)],
        createdAt: Date.now(),
      });
      log.add("artifact.created", { artifactId: id, kind: call.input.kind, title: call.input.title, bytes: content.length, basedOn: [...new Set(agent.imported)] }, agent.id);
      output = { artifactId: id, kind: call.input.kind, files: output.files, bytes: content.length, stats: output.stats };
    }
    const summary = call.tool === "run_command" ? clip(String(call.input.command ?? ""), 200) : clip(JSON.stringify(call.input), 200);
    state.jobs.push({
      id: call.toolCallId,
      batchId: batch.id,
      agentId: agent.id,
      tool: call.tool,
      summary,
      ok,
      exitCode: r?.exitCode,
      durationMs: r?.durationMs,
      at: Date.now(),
      importedAtRun: [...new Set(agent.imported)],
    });
    log.add("tool.result", { tool: call.tool, jobId: call.toolCallId, executor: "isolated-tool-runner", ok, exitCode: r?.exitCode, durationMs: r?.durationMs, summary, error: ok ? undefined : clip(String(output.error ?? ""), 400) }, agent.id);
    await resolveDeferred(state, agent, call.toolCallId, { jobId: call.toolCallId, ...output });
  }
}

async function resolveWaits(state: TaskState, log: EventLog) {
  for (const agent of allAgents(state)) {
    if (agent.status !== "waiting") continue;
    for (const d of [...agent.deferred]) {
      if (d.kind !== "wait") continue;
      const ids = d.refId.split(",");
      const targets = ids.map((id) => state.agents[id]);
      const finished = targets.every((t) => !t || !isAgentActive(t));
      // Completion notices from awaited agents do not wake the waiter early;
      // owner messages and messages from still-active agents do.
      const wakes = agent.inbox.some((m) => {
        const sender = state.agents[m.from];
        return !(ids.includes(m.from) && sender && !isAgentActive(sender));
      });
      if (!finished && !wakes) continue;
      const messages = agent.inbox.splice(0);
      const report = targets.map((t, i) =>
        t
          ? { id: t.id, name: t.name, status: t.status, reason: t.statusReason, result: t.result ? clip(t.result, 4000) : undefined, artifacts: state.artifacts.filter((a) => a.agentId === t.id).map((a) => a.id) }
          : { id: ids[i], status: "unknown" }
      );
      log.add("wait.resolved", { waitedFor: ids, allFinished: finished, messages: messages.length }, agent.id);
      await resolveDeferred(state, agent, d.toolCallId, { allFinished: finished, agents: report, messages });
    }
  }
}

async function handleDeferredCall(state: TaskState, log: EventLog, agent: AgentInstance, call: { toolCallId: string; toolName: string; input: unknown }, batchRef: { batch?: Batch }) {
  const input = (call.input ?? {}) as Record<string, unknown>;
  const deny = async (reason: string, extra: Record<string, unknown> = {}) => {
    log.add("tool.call", { tool: call.toolName, input: summarizeInput(input), decision: "denied", reason }, agent.id);
    await appendToolResult(transcript(state, agent.id), call.toolCallId, call.toolName, { error: "denied_by_policy", reason, ...extra });
  };
  if (!DEFERRED.has(call.toolName)) {
    await appendToolResult(transcript(state, agent.id), call.toolCallId, call.toolName, { error: "unknown tool" });
    return;
  }
  const decision = checkTool(state, agent, call.toolName);
  if (!decision.allow) return deny(decision.reason);
  const defer = (kind: "job" | "wait" | "approval", refId: string) =>
    agent.deferred.push({ toolCallId: call.toolCallId, toolName: call.toolName, kind, refId, input });

  if (call.toolName === "wait_for_agents") {
    const ids = (Array.isArray(input.agentIds) ? input.agentIds : []).map(String).filter((id) => state.agents[id] && id !== agent.id);
    if (!ids.length) return deny("no valid agent ids to wait for");
    log.add("tool.call", { tool: call.toolName, input: { agentIds: ids }, decision: "allowed", executor: "wait" }, agent.id);
    defer("wait", ids.join(","));
    return;
  }
  if (call.toolName === "request_permission" || call.toolName === "ask_owner") {
    const kind: Approval["kind"] = call.toolName === "ask_owner" ? "question" : (input.kind as Approval["kind"]);
    if (kind === "external")
      return deny("external side effects are unavailable: no connector-backed service for push, merge or deploy is configured in this workflow", { refusedAutomatically: true });
    if (kind === "tool") {
      const t = String(input.tool ?? "");
      if (!state.spec.catalog.tools[t]) return deny(`unknown tool ${t}`);
      if (!state.spec.policy.allowedTools.includes(t)) return deny(`tool ${t} is disabled by task policy, which agents and approvals cannot change`);
      if (agent.tools.includes(t) || agent.grants.includes(t)) return deny(`you already hold ${t}`);
    }
    if (kind === "budget" && !(Number(input.amountUsd) > 0)) return deny("amountUsd must be positive");
    const ap: Approval = {
      id: shortId("ap"),
      agentId: agent.id,
      toolCallId: call.toolCallId,
      kind,
      request: kind === "question" ? { question: input.question } : { tool: input.tool, amountUsd: input.amountUsd },
      justification: clip(String(input.justification ?? input.question ?? ""), 2000),
      status: "pending",
      createdAt: Date.now(),
    };
    state.approvals.push(ap);
    log.add("approval.requested", { approvalId: ap.id, kind, request: ap.request, justification: ap.justification }, agent.id);
    defer("approval", ap.id);
    return;
  }
  if (call.toolName === "import_artifact") {
    const art = state.artifacts.find((a) => a.id === input.artifactId);
    if (!art) return deny("unknown artifact");
  }
  if (call.toolName === "run_command" && state.spec.policy.execNetwork === "deny")
    return deny("the task requires commands without network access, and this platform cannot enforce that (no network namespaces or per-execution egress rules); failing closed");
  if (!batchRef.batch) {
    batchRef.batch = { id: shortId("bt"), agentId: agent.id, calls: [], createdAt: Date.now(), attempts: 0 };
    state.batches.push(batchRef.batch);
  }
  batchRef.batch.calls.push({ toolCallId: call.toolCallId, tool: call.toolName, input });
  log.add("tool.call", { tool: call.toolName, input: summarizeInput(input), decision: "queued", executor: "isolated-tool-runner", batchId: batchRef.batch.id }, agent.id);
  defer("job", batchRef.batch.id);
}

function summarizeInput(input: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) out[k] = typeof v === "string" ? clip(v, k === "content" ? 120 : 400) : v;
  return out;
}

async function runReserved(state: TaskState, log: EventLog, baseSystem: string) {
  const reserved = state.reservations.splice(0);
  syncReserved(state);
  const runs = reserved.map(async (res) => {
    const agent = state.agents[res.agentId];
    if (!agent || agent.status !== "ready") return;
    const pendingInbox = agent.inbox.splice(0);
    let message: string | null = null;
    if (!agent.started) message = initialMessage(state, agent);
    if (pendingInbox.length) {
      const inboxText = pendingInbox.map((m) => `[from ${m.from === "owner" || m.from === "runtime" ? m.from : `${state.agents[m.from]?.name ?? m.from} (${m.from})`}]\n${m.text}`).join("\n\n");
      message = message ? `${message}\n\n${inboxText}` : inboxText;
    }
    if (message === null && !agent.needsContinue) return;
    agent.started = true;
    agent.needsContinue = false;
    const events: AgentEvent[] = [];
    const ctx = { state, log, agent };
    const startedAt = Date.now();
    log.add("agent.turn_started", { reservedUsd: +res.usd.toFixed(4), turn: agent.turns + 1 }, agent.id);
    try {
      await runAgent({
        message,
        context: null,
        transcriptFile: transcript(state, agent.id),
        out: { event: (e) => events.push(e) },
        interactive: false,
        overrides: {
          system: systemPrompt(baseSystem, state, agent),
          tools: buildTools(ctx),
          effort: state.spec.catalog.roles[agent.role]?.effort,
          maxOutputTokens: state.spec.catalog.model.maxOutputTokensPerTurn,
          maxSteps: state.spec.policy.maxTurnsPerAgent,
          wallClockMs: state.spec.policy.deadlineAt - Date.now() - 5000,
        },
      });
    } catch (e) {
      events.push({ type: "error", error: e instanceof Error ? e.message : String(e) });
    }
    await afterTurn(state, log, agent, events, Date.now() - startedAt);
  });
  await Promise.all(runs);
}

async function afterTurn(state: TaskState, log: EventLog, agent: AgentInstance, events: AgentEvent[], durationMs: number) {
  const done = events.find((e): e is Extract<AgentEvent, { type: "done" }> => e.type === "done");
  const errors = events.filter((e): e is Extract<AgentEvent, { type: "error" }> => e.type === "error").map((e) => e.error);
  const totals = done?.totals ?? emptyUsage();
  const cost = costUsd(state.spec, totals);
  agent.spentUsd += cost;
  state.spentUsd += cost;
  addUsage(agent.usage, totals);
  addUsage(state.usage, totals);
  if (done) agent.turns = done.turn;
  agent.lastTurnAt = Date.now();
  const finish = done?.finishReason;
  const toolCalls = events.filter((e) => e.type === "tool-call").map((e) => (e as { toolName: string }).toolName);
  log.add(
    "agent.turn",
    { turn: agent.turns, finishReason: finish ?? "none", costUsd: +cost.toFixed(5), usage: totals, durationMs, toolCalls, text: done?.text ? clip(done.text, 1500) : undefined, errors: errors.length ? errors.map((e) => clip(e, 500)) : undefined },
    agent.id
  );
  if (TERMINAL.includes(state.status)) {
    if (!agent.parentId && agent.status === "ready") {
      agent.status = "done";
      agent.result = done?.text || state.finals.at(-1)?.summary;
      agent.endedAt = Date.now();
    }
    return;
  }
  if (agent.status !== "ready") return;
  if (finish === "tool-calls") {
    const pending = await pendingToolCalls(transcript(state, agent.id));
    const batchRef: { batch?: Batch } = {};
    for (const call of pending) await handleDeferredCall(state, log, agent, call, batchRef);
    if (agent.deferred.length) {
      agent.status = "waiting";
      agent.statusReason = [...new Set(agent.deferred.map((d) => d.kind))].join(", ");
    } else agent.needsContinue = true;
    return;
  }
  if (finish === "stop") {
    const text = done?.text ?? "";
    if (!agent.parentId) {
      if (agent.nudges < 2) {
        agent.nudges += 1;
        agent.inbox.push({ from: "runtime", text: "You ended your turn without calling submit_final. Deliver with submit_final (gates are checked in code), keep working, or use ask_owner if you are blocked.", at: Date.now() });
        log.add("agent.nudged", { reason: "ended without delivery", nudge: agent.nudges }, agent.id);
        return;
      }
      agent.status = "failed";
      agent.statusReason = "ended without delivery";
      agent.result = text;
      finishTask(state, log, "failed", "coordinator ended repeatedly without submitting a delivery");
      return;
    }
    agent.status = "done";
    agent.statusReason = undefined;
    agent.result = text;
    agent.endedAt = Date.now();
    log.add("agent.finished", { result: clip(text, 1500) }, agent.id);
    notifyParent(state, agent, `[${agent.name} (${agent.id}) finished]\n${clip(text, 6000)}`);
    return;
  }
  const reason = errors[0] ?? `model run ended with ${finish ?? "no result"}`;
  agent.status = "failed";
  agent.statusReason = clip(reason, 300);
  agent.endedAt = Date.now();
  log.add("agent.failed", { reason: clip(reason, 800) }, agent.id);
  if (!agent.parentId) finishTask(state, log, "failed", `coordinator failed: ${clip(reason, 200)}`);
  else notifyParent(state, agent, `[${agent.name} (${agent.id}) failed: ${clip(reason, 500)}]`);
}

async function reserveNext(state: TaskState, log: EventLog, baseSystemChars: number) {
  const p = state.spec.policy;
  const reservedIds = new Set(state.reservations.map((r) => r.agentId));
  const ready = allAgents(state)
    .filter((a) => a.status === "ready" && !reservedIds.has(a.id) && (!a.started || a.needsContinue || a.inbox.length > 0))
    .sort((a, b) => (a.lastTurnAt ?? 0) - (b.lastTurnAt ?? 0));
  for (const agent of ready) {
    if (state.reservations.length >= p.maxConcurrentAgents) break;
    if (agent.turns >= p.maxTurnsPerAgent) {
      stopAgents(state, log, [agent.id], `turn limit ${p.maxTurnsPerAgent} reached`, "failed");
      if (!agent.parentId) finishTask(state, log, "failed", "coordinator reached its turn limit");
      continue;
    }
    const bytes = (await transcriptBytes(state.taskId, agent.id)) + agent.inbox.reduce((s, m) => s + m.text.length, 0) + (agent.started ? 0 : state.spec.goal.length + agent.assignment.length);
    const usd = reservationUsd(state.spec, bytes, baseSystemChars + 4000);
    if (agentRemainingUsd(state, agent) < usd) {
      log.add("budget.denied", { scope: "agent", neededUsd: +usd.toFixed(4), remainingUsd: +agentRemainingUsd(state, agent).toFixed(4) }, agent.id);
      stopAgents(state, log, [agent.id], `agent budget $${agent.budgetUsd.toFixed(2)} cannot cover another worst-case turn ($${usd.toFixed(2)})`, "budget_exhausted");
      if (!agent.parentId) finishTask(state, log, "budget_exhausted", "coordinator budget exhausted");
      continue;
    }
    if (taskRemainingUsd(state) < usd) {
      log.add("budget.denied", { scope: "task", neededUsd: +usd.toFixed(4), remainingUsd: +taskRemainingUsd(state).toFixed(4) }, agent.id);
      continue;
    }
    state.reservations.push({ agentId: agent.id, usd, seq: state.lease?.seq ?? 0 });
    syncReserved(state);
    log.add("budget.reserved", { usd: +usd.toFixed(4) }, agent.id);
  }
}

function buildExecPayload(state: TaskState, batch: Batch, imports: Record<string, { kind: string; content: string }>, workspace: string | null) {
  return {
    type: "amc-exec",
    taskId: state.taskId,
    chainId: state.lease!.chainId,
    seq: state.lease!.seq,
    batchId: batch.id,
    agentId: batch.agentId,
    calls: batch.calls,
    workspace,
    imports,
    policy: { execNetwork: state.spec.policy.execNetwork, webDomains: state.spec.policy.webDomains, defaultTimeoutSec: 60, maxTimeoutSec: 120 },
  };
}

async function dispatchBatch(state: TaskState, log: EventLog): Promise<string | null> {
  const batch = state.batches.find((b) => !b.dispatchedAt) ?? state.batches.find((b) => b.dispatchedAt);
  if (!batch) return null;
  const agent = state.agents[batch.agentId];
  if (!agent || !isAgentActive(agent)) {
    state.batches = state.batches.filter((b) => b.id !== batch.id);
    return null;
  }
  if (batch.attempts >= TOOL_RUNNER_ATTEMPTS) {
    state.batches = state.batches.filter((b) => b.id !== batch.id);
    log.add("tool_runner.abandoned", { batchId: batch.id, attempts: batch.attempts }, agent.id);
    for (const c of batch.calls) await resolveDeferred(state, agent, c.toolCallId, { error: "the isolated tool runner did not report back after repeated attempts; nothing is known about this call's effects" });
    return null;
  }
  // Re-check policy immediately before execution: a pause, cancel, stop or
  // permission change since the call was queued applies here.
  for (const c of [...batch.calls]) {
    const d = checkTool(state, agent, c.tool);
    if (!d.allow) {
      batch.calls = batch.calls.filter((x) => x !== c);
      log.add("tool.call", { tool: c.tool, decision: "denied", reason: d.reason, phase: "pre-dispatch" }, agent.id);
      await resolveDeferred(state, agent, c.toolCallId, { error: "denied_by_policy", reason: d.reason });
    }
  }
  if (!batch.calls.length) {
    state.batches = state.batches.filter((b) => b.id !== batch.id);
    return null;
  }
  const imports: Record<string, { kind: string; content: string }> = {};
  for (const c of batch.calls)
    if (c.tool === "import_artifact") {
      const art = state.artifacts.find((a) => a.id === c.input.artifactId);
      if (art) imports[art.id] = { kind: art.kind, content: await readArtifactText(state.taskId, art.id) };
    }
  const wsFile = Bun.file(paths.workspace(state.taskId, agent.id));
  const workspace = (await wsFile.exists()) ? Buffer.from(await wsFile.arrayBuffer()).toString("base64") : null;
  batch.dispatchedAt = Date.now();
  batch.attempts += 1;
  state.lease!.seq += 1;
  log.add("tool_runner.dispatched", { batchId: batch.id, calls: batch.calls.map((c) => c.tool), attempt: batch.attempts, workspaceBytes: workspace ? Math.round((workspace.length * 3) / 4) : 0 }, agent.id);
  return JSON.stringify(buildExecPayload(state, batch, imports, workspace));
}

async function persist(state: TaskState, log: EventLog) {
  state.updatedAt = Date.now();
  state.ticks += 1;
  state.lastExec = { ...execRef(), at: Date.now() };
  if (state.lease) state.lease.expiresAt = Date.now() + LEASE_MS;
  await log.flush();
  await writeJson(paths.state(state.taskId), state);
}

function tickOutput(state: TaskState): string {
  state.lease!.seq += 1;
  return JSON.stringify({ type: "amc-tick", taskId: state.taskId, chainId: state.lease!.chainId, seq: state.lease!.seq });
}

export async function tick(raw: string, baseSystem: string): Promise<string | null> {
  const input = parseInput(raw);
  if (!input) return null;
  const taskId = safeId(input.taskId);
  let state = await readState(taskId);
  if (!state) {
    if (input.type !== "kick") return null;
    const spec = await readSpec(taskId);
    if (!spec) {
      console.error(`kick for ${taskId}: task not found`);
      return null;
    }
    state = initState(spec);
  }
  const log = new EventLog(state);
  const now = Date.now();

  if (input.type === "kick") {
    if (state.lease && state.lease.expiresAt > now) {
      console.error(`task ${taskId}: chain ${state.lease.chainId} holds the lease; it will apply new commands`);
      return null;
    }
    if (state.lease) {
      log.add("lease.recovered", { previousChain: state.lease.chainId, expiredAt: state.lease.expiresAt });
      chargeUnreconciled(state, log);
    }
    state.lease = { chainId: crypto.randomUUID(), seq: 0, expiresAt: now + LEASE_MS };
    log.add("lease.acquired", { chainId: state.lease.chainId });
  } else if (!state.lease || state.lease.chainId !== input.chainId || state.lease.seq !== input.seq) {
    console.error(`task ${taskId}: stale ${input.type} (chain ${input.chainId} seq ${input.seq}); exiting`);
    return null;
  }

  await applyCommands(state, log);
  if (!TERMINAL.includes(state.status) && now >= state.spec.policy.deadlineAt) finishTask(state, log, "timed_out", "deadline reached");
  if (input.type === "amc-exec-result") await ingestExecResult(state, log, input);

  const blocked = taskBlocksWork(state);
  if (!blocked && state.status === "queued") {
    state.status = "running";
    state.startedAt = now;
    const coord = createCoordinator(state);
    log.add("task.started", { coordinatorId: coord.id });
    log.add("agent.spawned", { name: coord.name, role: coord.role, tools: coord.tools, budgetUsd: coord.budgetUsd, parentId: null }, coord.id);
  }
  if (!blocked && (state.status === "paused" || state.status === "halted" || state.status === "waiting")) {
    log.add("task.status", { status: "running", reason: "resumed" });
    state.status = "running";
    state.statusReason = undefined;
  }
  await resolveWaits(state, log);

  if (blocked) {
    if (!TERMINAL.includes(state.status)) {
      const status = state.halted ? "halted" : state.paused ? "paused" : state.status;
      if (status !== state.status) log.add("task.status", { status, reason: blocked });
      state.status = status;
      state.statusReason = blocked;
    }
    // Reservations were made for model requests that will now not happen.
    state.reservations = [];
    syncReserved(state);
    log.add("chain.ended", { reason: blocked });
    state.lease = null;
    await persist(state, log);
    return null;
  }

  // A pending tool batch always goes first, right after the fresh policy read.
  const execPayload = await dispatchBatch(state, log);
  if (execPayload) {
    await persist(state, log);
    return execPayload;
  }

  if (input.type !== "kick") {
    await runReserved(state, log, baseSystem);
    await resolveWaits(state, log);
  }

  if (!TERMINAL.includes(state.status)) await reserveNext(state, log, baseSystem.length);

  if (!TERMINAL.includes(state.status) && (state.batches.length || state.reservations.length)) {
    const out = tickOutput(state);
    await persist(state, log);
    return out;
  }

  if (!TERMINAL.includes(state.status)) {
    const active = allAgents(state).filter(isAgentActive);
    const approvals = state.approvals.filter((a) => a.status === "pending");
    if (approvals.length) {
      state.status = "waiting";
      state.statusReason = `waiting for owner: ${approvals.length} pending approval(s)`;
    } else if (active.some((a) => a.status === "ready")) {
      finishTask(state, log, "budget_exhausted", "task budget cannot cover another worst-case model turn");
    } else if (active.length) {
      state.status = "waiting";
      state.statusReason = "agents are waiting with no runnable work";
    } else {
      finishTask(state, log, "failed", "no active agents and no delivery");
    }
    log.add("task.status", { status: state.status, reason: state.statusReason });
  }
  log.add("chain.ended", { reason: state.statusReason ?? state.status });
  state.lease = null;
  await persist(state, log);
  return null;
}
