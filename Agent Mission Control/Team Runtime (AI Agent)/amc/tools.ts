// Builds one agent instance's tool set. Only tools the instance is permitted to
// hold are offered at all, and every call is re-checked against live policy
// before it runs (defence in depth: the model never sees a tool it may not use,
// and a stale tool list can still not bypass a pause, cancel or budget stop).
//
// Tools with an `execute` run here, in the runtime, and only touch the task
// registry. Tools without one are deferred: the model's call is recorded and the
// runtime resolves it later (isolated Tool Runner execution, owner approval, or
// waiting on other agents), appending the result to the agent's transcript.
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { checkSpawn, checkTool, descendants, isAgentActive } from "./policy";
import type { EventLog } from "./store";
import type { AgentInstance, Review, TaskState } from "./types";
import { newAgent, readArtifactText, stopAgents } from "./registry";

export type ToolCtx = { state: TaskState; log: EventLog; agent: AgentInstance };

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

function summarize(input: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input && typeof input === "object")
    for (const [k, v] of Object.entries(input as Record<string, unknown>))
      out[k] = typeof v === "string" ? clip(v, 300) : v;
  return out;
}

function guarded<I>(ctx: ToolCtx, name: string, fn: (input: I) => Promise<unknown> | unknown) {
  return async (input: I) => {
    const decision = checkTool(ctx.state, ctx.agent, name);
    ctx.log.add(
      "tool.call",
      { tool: name, input: summarize(input), executor: "runtime", decision: decision.allow ? "allowed" : "denied", reason: decision.allow ? undefined : decision.reason },
      ctx.agent.id
    );
    if (!decision.allow) return { error: "denied_by_policy", reason: decision.reason };
    try {
      const result = await fn(input);
      const err = result && typeof result === "object" && "error" in (result as object);
      ctx.log.add("tool.result", { tool: name, ok: !err, output: summarize(result) }, ctx.agent.id);
      return result;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      ctx.log.add("tool.result", { tool: name, ok: false, error: message }, ctx.agent.id);
      return { error: message };
    }
  };
}

function teamStatus(state: TaskState) {
  const p = state.spec.policy;
  return {
    task: {
      status: state.status,
      budgetUsd: p.budgetUsd,
      spentUsd: +state.spentUsd.toFixed(4),
      reservedUsd: +state.reservedUsd.toFixed(4),
      minutesLeft: Math.max(0, Math.round((p.deadlineAt - Date.now()) / 60000)),
      instances: `${state.order.length}/${p.maxInstances}`,
    },
    agents: state.order.map((id) => {
      const a = state.agents[id]!;
      return {
        id,
        name: a.name,
        role: a.role,
        parent: a.parentId,
        status: a.status,
        reason: a.statusReason,
        budgetUsd: a.budgetUsd,
        spentUsd: +a.spentUsd.toFixed(4),
        revisionRounds: a.revisionRounds,
        result: a.result ? clip(a.result, 400) : undefined,
      };
    }),
    artifacts: state.artifacts.map((x) => ({ id: x.id, kind: x.kind, title: x.title, by: x.agentId, files: x.files.slice(0, 20), basedOn: x.basedOn })),
    reviews: state.reviews.map((r) => ({ artifactId: r.artifactId, reviewer: r.reviewerId, verdict: r.verdict, evidenceVerified: r.evidenceVerified })),
    pendingApprovals: state.approvals.filter((a) => a.status === "pending").map((a) => ({ id: a.id, agent: a.agentId, kind: a.kind })),
  };
}

function canMessage(state: TaskState, from: AgentInstance, to: AgentInstance): boolean {
  if (to.id === from.parentId || to.parentId === from.id) return true;
  return to.parentId !== null && to.parentId === from.parentId;
}

export function deliveryGates(state: TaskState, artifactIds: string[]) {
  const spec = state.spec;
  const gates: { name: string; passed: boolean; detail: string }[] = [];
  const unknown = artifactIds.filter((id) => !state.artifacts.some((a) => a.id === id));
  gates.push({ name: "artifacts exist", passed: unknown.length === 0, detail: unknown.length ? `unknown: ${unknown.join(", ")}` : `${artifactIds.length} artifact(s)` });
  if (spec.kind !== "coding") return gates;
  const patches = state.artifacts.filter((a) => artifactIds.includes(a.id) && a.kind === "patch");
  if (spec.policy.requireReview) {
    const missing = patches.filter((p) => !state.reviews.some((r) => r.artifactId === p.id && r.verdict === "approve" && r.reviewerId !== p.agentId));
    gates.push({
      name: "independent approving review",
      passed: missing.length === 0,
      detail: patches.length === 0 ? "no patch artifacts delivered" : missing.length ? `unreviewed or not approved: ${missing.map((m) => m.id).join(", ")}` : "every delivered patch approved by a different agent",
    });
  }
  if (spec.policy.requireTests) {
    const missing = patches.filter((p) => !state.reviews.some((r) => r.artifactId === p.id && r.verdict === "approve" && r.evidenceVerified));
    gates.push({
      name: "verified test evidence",
      passed: missing.length === 0,
      detail: patches.length === 0 ? "no patch artifacts delivered" : missing.length ? `no passing evidence from the reviewer's workspace: ${missing.map((m) => m.id).join(", ")}` : "passing command evidence recorded for every delivered patch",
    });
  }
  return gates;
}

const deferredDescriptions: Record<string, { schema: z.ZodTypeAny; note: string }> = {
  wait_for_agents: {
    schema: z.object({ agentIds: z.array(z.string()).min(1).max(12), reason: z.string().max(300).optional() }),
    note: "Returns when every listed agent has finished (or failed/stopped), or earlier when a message arrives for you.",
  },
  request_permission: {
    schema: z.object({
      kind: z.enum(["tool", "budget", "external"]),
      tool: z.string().optional().describe("For kind=tool: the catalog tool you need."),
      amountUsd: z.number().positive().max(50).optional().describe("For kind=budget: the extra budget for yourself."),
      action: z.string().max(500).optional().describe("For kind=external: the external action, e.g. push branch."),
      justification: z.string().min(10).max(1500),
    }),
    note: "Waits for the task owner's decision.",
  },
  ask_owner: { schema: z.object({ question: z.string().min(5).max(2000) }), note: "Waits for the owner's answer." },
  list_files: { schema: z.object({ path: z.string().max(400).optional() }), note: "Runs in your isolated workspace." },
  read_file: {
    schema: z.object({ path: z.string().max(400), offset: z.number().int().min(0).optional(), maxChars: z.number().int().min(100).max(60000).optional() }),
    note: "Runs in your isolated workspace.",
  },
  write_file: { schema: z.object({ path: z.string().max(400), content: z.string().max(400000) }), note: "Runs in your isolated workspace." },
  replace_in_file: {
    schema: z.object({ path: z.string().max(400), old: z.string().min(1), new: z.string() }),
    note: "The old text must occur exactly once.",
  },
  run_command: {
    schema: z.object({ command: z.string().min(1).max(8000), timeoutSec: z.number().int().min(1).max(120).optional() }),
    note: "bash in your workspace; separate Isolated Tool Runner execution per batch; the process group is killed at the timeout. The result includes a jobId usable as review evidence.",
  },
  export_artifact: {
    schema: z.object({
      kind: z.enum(["patch", "document"]),
      title: z.string().min(3).max(160),
      description: z.string().max(2000),
      path: z.string().max(400).optional().describe("For documents: the workspace file to export."),
    }),
    note: "A patch contains every change in your workspace since its empty root, including imported artifacts.",
  },
  import_artifact: { schema: z.object({ artifactId: z.string() }), note: "Patches are applied with git apply --3way and committed." },
  web_fetch: { schema: z.object({ url: z.string().url() }), note: "HTTPS GET; only allowlisted domains; redirects re-checked." },
};

export function buildTools(ctx: ToolCtx): ToolSet {
  const { state, agent } = ctx;
  const catalog = state.spec.catalog.tools;
  const held = new Set([...agent.tools, ...agent.grants].filter((t) => state.spec.policy.allowedTools.includes(t)));
  const tools: ToolSet = {};
  const add = (name: string, t: ToolSet[string]) => {
    if (held.has(name)) tools[name] = t;
  };

  add("team_status", tool({ description: catalog.team_status!.description, inputSchema: z.object({}), execute: guarded(ctx, "team_status", () => teamStatus(state)) }));

  add(
    "spawn_agent",
    tool({
      description: `${catalog.spawn_agent!.description} The child's permissions are the role profile narrowed by yours; its budget is capped per agent.`,
      inputSchema: z.object({
        role: z.string().describe(`One of: ${state.spec.catalog.profiles[agent.profile]?.canSpawn.join(", ")}`),
        name: z.string().min(2).max(40),
        assignment: z.string().min(20).max(6000),
        persona: z.string().max(500).optional(),
        tools: z.array(z.string()).optional().describe("Optional narrower tool list."),
        budgetUsd: z.number().positive().optional(),
      }),
      execute: guarded(ctx, "spawn_agent", (input: { role: string; name: string; assignment: string; persona?: string; tools?: string[]; budgetUsd?: number }) => {
        const decision = checkSpawn(state, agent, input);
        if (!decision.allow) {
          ctx.log.add("policy.denied", { action: "spawn_agent", reason: decision.reason, role: input.role }, agent.id);
          return { error: "denied_by_policy", reason: decision.reason };
        }
        const child = newAgent(state, {
          role: input.role,
          name: input.name,
          assignment: input.assignment,
          persona: input.persona,
          parentId: agent.id,
          depth: agent.depth + 1,
          tools: decision.tools!,
          ceiling: decision.ceiling!,
          budgetUsd: decision.budgetUsd!,
        });
        ctx.log.add("agent.spawned", { childId: child.id, name: child.name, role: child.role, tools: child.tools, budgetUsd: child.budgetUsd, parentId: agent.id }, child.id);
        return { agentId: child.id, role: child.role, tools: child.tools, budgetUsd: child.budgetUsd };
      }),
    })
  );

  add(
    "send_message",
    tool({
      description: catalog.send_message!.description,
      inputSchema: z.object({ to: z.string().describe('Agent id, or "parent".'), text: z.string().min(1).max(6000) }),
      execute: guarded(ctx, "send_message", ({ to, text }: { to: string; text: string }) => {
        const targetId = to === "parent" ? agent.parentId : to;
        const target = targetId ? state.agents[targetId] : undefined;
        if (!target) return { error: "unknown recipient" };
        if (!canMessage(state, agent, target)) return { error: "you may message only your parent, children and siblings" };
        if (!isAgentActive(target)) return { error: `recipient is ${target.status}; use request_revision to reopen a finished child` };
        target.inbox.push({ from: agent.id, text, at: Date.now() });
        return { delivered: true, to: target.id };
      }),
    })
  );

  add(
    "request_revision",
    tool({
      description: catalog.request_revision!.description,
      inputSchema: z.object({ agentId: z.string(), feedback: z.string().min(10).max(8000) }),
      execute: guarded(ctx, "request_revision", ({ agentId, feedback }: { agentId: string; feedback: string }) => {
        const target = state.agents[agentId];
        if (!target || target.parentId !== agent.id) return { error: "you can only request revisions from your own children" };
        if (target.status !== "done") return { error: `child is ${target.status}; only finished children can be reopened` };
        const max = state.spec.policy.maxReviewRounds;
        if (target.revisionRounds >= max) {
          ctx.log.add("policy.denied", { action: "request_revision", reason: `review round limit ${max} reached`, target: agentId }, agent.id);
          return { error: "denied_by_policy", reason: `review round limit ${max} reached for ${agentId}` };
        }
        if (target.spentUsd >= target.budgetUsd) return { error: "child has no budget left" };
        target.revisionRounds += 1;
        target.status = "ready";
        target.statusReason = `revision ${target.revisionRounds}/${max}`;
        target.endedAt = undefined;
        target.inbox.push({ from: agent.id, text: `Revision requested (round ${target.revisionRounds} of ${max}):\n${feedback}`, at: Date.now() });
        return { reopened: agentId, round: target.revisionRounds, maxRounds: max };
      }),
    })
  );

  add(
    "read_artifact",
    tool({
      description: catalog.read_artifact!.description,
      inputSchema: z.object({ artifactId: z.string(), offset: z.number().int().min(0).optional(), maxChars: z.number().int().min(200).max(40000).optional() }),
      execute: guarded(ctx, "read_artifact", async ({ artifactId, offset = 0, maxChars = 20000 }: { artifactId: string; offset?: number; maxChars?: number }) => {
        const meta = state.artifacts.find((a) => a.id === artifactId);
        if (!meta) return { error: "unknown artifact" };
        const text = await readArtifactText(state.taskId, artifactId);
        return { ...meta, offset, totalChars: text.length, content: text.slice(offset, offset + maxChars), truncated: offset + maxChars < text.length };
      }),
    })
  );

  add(
    "submit_review",
    tool({
      description: `${catalog.submit_review!.description} Evidence counts only if it is your own run_command jobs, exit code 0, run after importing this artifact.`,
      inputSchema: z.object({
        artifactId: z.string(),
        verdict: z.enum(["approve", "request_changes", "reject"]),
        summary: z.string().min(10).max(4000),
        findings: z.array(z.object({ severity: z.enum(["blocker", "major", "minor", "nit"]), detail: z.string().max(2000) })).max(30),
        evidenceJobIds: z.array(z.string()).max(10),
      }),
      execute: guarded(ctx, "submit_review", (input: { artifactId: string; verdict: Review["verdict"]; summary: string; findings: Review["findings"]; evidenceJobIds: string[] }) => {
        const art = state.artifacts.find((a) => a.id === input.artifactId);
        if (!art) return { error: "unknown artifact" };
        if (art.agentId === agent.id) return { error: "denied_by_policy", reason: "agents cannot review their own artifacts" };
        const jobs = input.evidenceJobIds.map((id) => state.jobs.find((j) => j.id === id));
        const problems: string[] = [];
        jobs.forEach((j, i) => {
          const id = input.evidenceJobIds[i];
          if (!j) problems.push(`${id}: unknown job`);
          else if (j.agentId !== agent.id) problems.push(`${id}: not your job`);
          else if (j.tool !== "run_command") problems.push(`${id}: not a command`);
          else if (j.exitCode !== 0) problems.push(`${id}: exit code ${j.exitCode}`);
          else if (!j.importedAtRun.includes(art.id)) problems.push(`${id}: ran before importing ${art.id}`);
        });
        const verified = input.evidenceJobIds.length > 0 && problems.length === 0;
        const review: Review = {
          id: `rv_${crypto.randomUUID().slice(0, 8)}`,
          artifactId: art.id,
          reviewerId: agent.id,
          verdict: input.verdict,
          summary: input.summary,
          findings: input.findings,
          evidenceJobIds: input.evidenceJobIds,
          evidenceVerified: verified,
          evidenceNote: verified ? "exit code 0 in reviewer's isolated workspace after import" : problems.join("; ") || "no evidence jobs given",
          at: Date.now(),
        };
        state.reviews.push(review);
        ctx.log.add("review.submitted", { reviewId: review.id, artifactId: art.id, verdict: review.verdict, evidenceVerified: verified, note: review.evidenceNote }, agent.id);
        return { reviewId: review.id, evidenceVerified: verified, evidenceNote: review.evidenceNote };
      }),
    })
  );

  add(
    "submit_final",
    tool({
      description: `${catalog.submit_final!.description} Only the coordinator can deliver. Stops all other agents.`,
      inputSchema: z.object({ summary: z.string().min(20).max(20000), artifactIds: z.array(z.string()).max(20), acceptGaps: z.boolean().optional() }),
      execute: guarded(ctx, "submit_final", ({ summary, artifactIds, acceptGaps = false }: { summary: string; artifactIds: string[]; acceptGaps?: boolean }) => {
        if (agent.parentId !== null) return { error: "denied_by_policy", reason: "only the coordinator can deliver" };
        const gates = deliveryGates(state, artifactIds);
        const failed = gates.filter((g) => !g.passed);
        if (failed.length && !acceptGaps) {
          ctx.log.add("final.blocked", { gates }, agent.id);
          return { error: "delivery_gates_failed", gates, hint: "Close the gaps, or resubmit with acceptGaps=true and state the gaps in the summary." };
        }
        state.finals.push({ at: Date.now(), summary, artifactIds, gates, acceptedGaps: failed.length > 0 });
        state.status = failed.length ? "completed_unverified" : "completed";
        state.endedAt = Date.now();
        state.statusReason = failed.length ? `delivered with unmet gates: ${failed.map((g) => g.name).join(", ")}` : "delivered; all gates passed";
        stopAgents(state, ctx.log, descendants(state, agent.id), "task delivered");
        ctx.log.add("final.submitted", { artifactIds, gates, acceptedGaps: failed.length > 0 }, agent.id);
        return { delivered: true, status: state.status, gates };
      }),
    })
  );

  for (const [name, def] of Object.entries(deferredDescriptions)) {
    const meta = catalog[name];
    if (!meta) continue;
    add(name, tool({ description: `${meta.description} ${def.note} (asynchronous: the result arrives on your next turn)`, inputSchema: def.schema }));
  }
  return tools;
}

export const DEFERRED = new Set(Object.keys(deferredDescriptions));
