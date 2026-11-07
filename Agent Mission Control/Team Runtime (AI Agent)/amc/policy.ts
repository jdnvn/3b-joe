// Policy enforcement lives here, in code, never in prompts. Every decision the
// runtime makes about tools, delegation, budgets and delivery goes through these
// functions and is recorded in the event log with its reason.
import type { AgentInstance, TaskSpec, TaskState, Usage } from "./types";
import { TERMINAL } from "./types";

export type Decision = { allow: true } | { allow: false; reason: string };

export function costUsd(spec: TaskSpec, u: Usage): number {
  const p = spec.catalog.model.pricingUsdPerMTok;
  const noCache = Math.max(0, u.inputTokens - u.cacheReadTokens - u.cacheWriteTokens);
  return (
    (noCache * p.input +
      u.cacheReadTokens * p.cacheRead +
      u.cacheWriteTokens * p.cacheWrite +
      u.outputTokens * p.output) /
    1_000_000
  );
}

// Worst-case cost of one model request: every input token billed at the higher
// of input and cache-write price, plus the full output cap. Reserved before the
// request is allowed to start, and charged in full if the execution never
// reports back.
export function reservationUsd(spec: TaskSpec, transcriptBytes: number, systemChars: number): number {
  const p = spec.catalog.model.pricingUsdPerMTok;
  const inputTokens = Math.ceil((transcriptBytes + systemChars) / 3) + 6000;
  const outputTokens = spec.catalog.model.maxOutputTokensPerTurn;
  return (inputTokens * Math.max(p.input, p.cacheWrite) + outputTokens * p.output) / 1_000_000;
}

export function taskRemainingUsd(state: TaskState): number {
  return state.spec.policy.budgetUsd - state.spentUsd - state.reservedUsd;
}

export function agentRemainingUsd(state: TaskState, agent: AgentInstance): number {
  const reserved = state.reservations
    .filter((r) => r.agentId === agent.id)
    .reduce((s, r) => s + r.usd, 0);
  return agent.budgetUsd - agent.spentUsd - reserved;
}

export function isAgentActive(agent: AgentInstance): boolean {
  return agent.status === "ready" || agent.status === "waiting";
}

export function taskBlocksWork(state: TaskState): string | null {
  if (TERMINAL.includes(state.status)) return `task is ${state.status}`;
  if (state.halted) return "global halt is active";
  if (state.paused) return "task is paused";
  if (Date.now() >= state.spec.policy.deadlineAt) return "task deadline passed";
  return null;
}

// The tools a role may hold in this task: role profile ∩ task ceiling, minus
// tools the task's network/exec policy disables.
export function roleTools(spec: TaskSpec, role: string): string[] {
  const roleDef = spec.catalog.roles[role];
  if (!roleDef) return [];
  const profile = spec.catalog.profiles[roleDef.profile];
  if (!profile) return [];
  return profile.tools.filter((t) => spec.policy.allowedTools.includes(t));
}

export function checkTool(state: TaskState, agent: AgentInstance, tool: string): Decision {
  const blocked = taskBlocksWork(state);
  if (blocked) return { allow: false, reason: blocked };
  if (!isAgentActive(agent)) return { allow: false, reason: `agent is ${agent.status}` };
  if (!agent.tools.includes(tool) && !agent.grants.includes(tool))
    return { allow: false, reason: `tool ${tool} is not in this agent's permission profile` };
  if (!state.spec.policy.allowedTools.includes(tool))
    return { allow: false, reason: `tool ${tool} is disabled by task policy` };
  if (tool === "run_command" && state.spec.policy.execNetwork === "disabled")
    return { allow: false, reason: "code execution is disabled by task policy" };
  if (tool === "web_fetch" && state.spec.policy.webDomains.length === 0)
    return { allow: false, reason: "no web domains are allowlisted for this task" };
  return { allow: true };
}

export type SpawnRequest = {
  role: string;
  name: string;
  assignment: string;
  persona?: string;
  tools?: string[];
  budgetUsd?: number;
};

export function checkSpawn(
  state: TaskState,
  parent: AgentInstance,
  req: SpawnRequest
): Decision & { tools?: string[]; ceiling?: string[]; budgetUsd?: number } {
  const spec = state.spec;
  const parentProfile = spec.catalog.profiles[parent.profile];
  if (!parentProfile?.canSpawn.length)
    return { allow: false, reason: `${parent.role} agents cannot delegate` };
  if (!parentProfile.canSpawn.includes(req.role))
    return { allow: false, reason: `${parent.role} may spawn only: ${parentProfile.canSpawn.join(", ")}` };
  if (!spec.catalog.roles[req.role]) return { allow: false, reason: `unknown role ${req.role}` };
  if (parent.depth + 1 > spec.policy.maxDepth)
    return { allow: false, reason: `delegation depth limit ${spec.policy.maxDepth} reached` };
  if (state.order.length >= spec.policy.maxInstances)
    return { allow: false, reason: `instance limit ${spec.policy.maxInstances} reached` };
  // Children receive a subset of what the parent may delegate: never more than
  // the parent's own ceiling, the child role's profile, and the task policy.
  const roleAllowed = roleTools(spec, req.role).filter((t) => parent.ceiling.includes(t));
  const requested = req.tools?.length ? req.tools : roleAllowed;
  const excess = requested.filter((t) => !roleAllowed.includes(t));
  if (excess.length)
    return { allow: false, reason: `requested tools exceed the delegable set: ${excess.join(", ")}` };
  const childProfile = spec.catalog.profiles[spec.catalog.roles[req.role]!.profile]!;
  // A child lead may delegate what it can hand to the roles it may spawn, but
  // still only within the parent's ceiling.
  const delegable = new Set(requested);
  for (const r of childProfile.canSpawn)
    for (const t of roleTools(spec, r)) if (parent.ceiling.includes(t)) delegable.add(t);
  const cap = Math.min(spec.policy.agentBudgetUsd, spec.catalog.hardLimits.agentBudgetUsd ?? Infinity);
  const budgetUsd = Math.min(req.budgetUsd ?? cap, cap);
  if (!(budgetUsd > 0)) return { allow: false, reason: "budget must be positive" };
  if (taskRemainingUsd(state) <= 0.01) return { allow: false, reason: "task budget is exhausted" };
  return { allow: true, tools: requested, ceiling: [...delegable], budgetUsd };
}

export function descendants(state: TaskState, id: string): string[] {
  const out: string[] = [];
  for (const a of state.order) {
    let cur = state.agents[a];
    while (cur?.parentId) {
      if (cur.parentId === id) {
        out.push(a);
        break;
      }
      cur = state.agents[cur.parentId];
    }
  }
  return out;
}
