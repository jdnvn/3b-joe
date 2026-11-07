import { stat } from "node:fs/promises";
import type { ModelMessage } from "ai";
import { roleTools } from "./policy";
import { type EventLog, paths } from "./store";
import type { AgentInstance, TaskState } from "./types";
import { appendRecords, emptyUsage, readHistory } from "../runtime/transcript";

const WORKSPACE_TOOLS = ["list_files", "read_file", "write_file", "replace_in_file", "run_command", "export_artifact", "import_artifact"];

export function shortId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

export function newAgent(
  state: TaskState,
  init: {
    role: string;
    name: string;
    assignment: string;
    persona?: string;
    parentId: string | null;
    depth: number;
    tools: string[];
    ceiling: string[];
    budgetUsd: number;
  }
): AgentInstance {
  const role = state.spec.catalog.roles[init.role]!;
  const agent: AgentInstance = {
    id: shortId("ag"),
    name: init.name.replace(/[^\w .-]/g, "").slice(0, 40) || role.label,
    role: init.role,
    profile: role.profile,
    persona: init.persona?.slice(0, 500),
    parentId: init.parentId,
    depth: init.depth,
    assignment: init.assignment,
    status: "ready",
    tools: init.tools,
    ceiling: init.ceiling,
    grants: [],
    budgetUsd: init.budgetUsd,
    spentUsd: 0,
    turns: 0,
    usage: emptyUsage(),
    revisionRounds: 0,
    inbox: [],
    needsContinue: false,
    started: false,
    deferred: [],
    imported: [],
    nudges: 0,
    createdAt: Date.now(),
    hasWorkspace: init.tools.some((t) => WORKSPACE_TOOLS.includes(t)),
  };
  state.agents[agent.id] = agent;
  state.order.push(agent.id);
  return agent;
}

export function createCoordinator(state: TaskState): AgentInstance {
  const tools = roleTools(state.spec, "coordinator");
  return newAgent(state, {
    role: "coordinator",
    name: "Coordinator",
    assignment: state.spec.goal,
    parentId: null,
    depth: 0,
    tools,
    ceiling: [...state.spec.policy.allowedTools],
    budgetUsd: state.spec.policy.agentBudgetUsd,
  });
}

// Stopping is cooperative: the agent gets no further model requests or tool
// dispatches, pending deferred calls are abandoned, and approvals expire. Work
// that already happened (including external effects) is not undone.
export function stopAgents(state: TaskState, log: EventLog, ids: string[], reason: string, status: AgentInstance["status"] = "stopped") {
  for (const id of ids) {
    const a = state.agents[id];
    if (!a || !(a.status === "ready" || a.status === "waiting")) continue;
    a.status = status;
    a.statusReason = reason;
    a.endedAt = Date.now();
    a.deferred = [];
    a.needsContinue = false;
    state.batches = state.batches.filter((b) => b.agentId !== id);
    state.reservations = state.reservations.filter((r) => r.agentId !== id);
    for (const ap of state.approvals) if (ap.agentId === id && ap.status === "pending") ap.status = "expired";
    log.add("agent.stopped", { reason, status }, id);
    if (a.parentId) notifyParent(state, a, `[${a.name} (${a.id}) ${status}: ${reason}]`);
  }
  state.reservedUsd = state.reservations.reduce((s, r) => s + r.usd, 0);
}

export function notifyParent(state: TaskState, child: AgentInstance, text: string) {
  const parent = child.parentId ? state.agents[child.parentId] : undefined;
  if (parent && (parent.status === "ready" || parent.status === "waiting"))
    parent.inbox.push({ from: child.id, text, at: Date.now() });
}

export async function readArtifactText(taskId: string, artifactId: string): Promise<string> {
  const file = Bun.file(paths.artifact(taskId, artifactId));
  return (await file.exists()) ? file.text() : "";
}

export async function transcriptBytes(taskId: string, agentId: string): Promise<number> {
  try {
    return (await stat(paths.transcript(taskId, agentId))).size;
  } catch {
    return 0;
  }
}

export type PendingCall = { toolCallId: string; toolName: string; input: unknown };

// Tool calls in the agent's latest assistant message that have no result yet:
// exactly the deferred calls the runtime still owes the model.
export async function pendingToolCalls(file: string): Promise<PendingCall[]> {
  const { messages } = await readHistory(file);
  let lastAssistant = -1;
  for (let i = messages.length - 1; i >= 0; i--)
    if (messages[i]!.role === "assistant") {
      lastAssistant = i;
      break;
    }
  if (lastAssistant < 0) return [];
  const content = messages[lastAssistant]!.content;
  if (!Array.isArray(content)) return [];
  const calls = content
    .filter((p): p is Extract<typeof p, { type: "tool-call" }> => (p as { type: string }).type === "tool-call")
    .map((p) => ({ toolCallId: p.toolCallId, toolName: p.toolName, input: p.input }));
  const answered = new Set<string>();
  for (const m of messages.slice(lastAssistant + 1))
    if (m.role === "tool" && Array.isArray(m.content))
      for (const part of m.content) if (part.type === "tool-result") answered.add(part.toolCallId);
  return calls.filter((c) => !answered.has(c.toolCallId));
}

export async function appendToolResult(file: string, toolCallId: string, toolName: string, value: unknown) {
  const message: ModelMessage = {
    role: "tool",
    content: [{ type: "tool-result", toolCallId, toolName, output: { type: "json", value: value as never } }],
  };
  await appendRecords(file, [{ kind: "message", at: Date.now(), message }]);
}
