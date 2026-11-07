import type { AgentStatus, EventRecord, TaskStatus } from "./types";

export function usd(n: number | undefined, digits?: number): string {
  const v = n ?? 0;
  const d = digits ?? (Math.abs(v) < 0.1 ? 3 : 2);
  return `$${v.toFixed(d)}`;
}

export function tokens(n: number | undefined): string {
  const v = n ?? 0;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
}

export function ago(at: number | undefined, now: number): string {
  if (!at) return "—";
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export function clock(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function dateTime(at: number): string {
  return new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function bytes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} MB`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)} KB`;
  return `${n} B`;
}

type Tone = { text: string; dot: string; label: string };

const TASK_TONE: Record<TaskStatus, Tone> = {
  queued: { text: "text-dim", dot: "bg-faint", label: "Queued" },
  running: { text: "text-go", dot: "bg-go", label: "Running" },
  waiting: { text: "text-wait", dot: "bg-wait", label: "Waiting" },
  paused: { text: "text-warn", dot: "bg-warn", label: "Paused" },
  halted: { text: "text-stop", dot: "bg-stop", label: "Halted" },
  completed: { text: "text-go", dot: "bg-go", label: "Completed" },
  completed_unverified: { text: "text-warn", dot: "bg-warn", label: "Delivered · gaps" },
  failed: { text: "text-stop", dot: "bg-stop", label: "Failed" },
  cancelled: { text: "text-dim", dot: "bg-faint", label: "Cancelled" },
  timed_out: { text: "text-stop", dot: "bg-stop", label: "Timed out" },
  budget_exhausted: { text: "text-stop", dot: "bg-stop", label: "Budget exhausted" },
};

export function taskTone(s: string): Tone {
  return TASK_TONE[s as TaskStatus] ?? { text: "text-dim", dot: "bg-faint", label: s };
}

const AGENT_TONE: Record<AgentStatus, Tone> = {
  ready: { text: "text-go", dot: "bg-go", label: "Active" },
  waiting: { text: "text-wait", dot: "bg-wait", label: "Waiting" },
  done: { text: "text-dim", dot: "bg-go/50", label: "Done" },
  failed: { text: "text-stop", dot: "bg-stop", label: "Failed" },
  stopped: { text: "text-faint", dot: "bg-faint", label: "Stopped" },
  budget_exhausted: { text: "text-stop", dot: "bg-stop", label: "Out of budget" },
};

export function agentTone(s: string): Tone {
  return AGENT_TONE[s as AgentStatus] ?? { text: "text-dim", dot: "bg-faint", label: s };
}

// ---------- events ----------

export type EventCategory = "model" | "tools" | "team" | "delivery" | "budget" | "policy" | "control";

export const CATEGORIES: { id: EventCategory; label: string; color: string; hex: string }[] = [
  { id: "model", label: "Model turns", color: "text-[#c4b5fd]", hex: "#a78bfa" },
  { id: "tools", label: "Tools", color: "text-wait", hex: "#38bdf8" },
  { id: "team", label: "Team", color: "text-go", hex: "#4ade80" },
  { id: "delivery", label: "Artifacts & reviews", color: "text-signal", hex: "#ffb21a" },
  { id: "budget", label: "Budget", color: "text-[#f0abfc]", hex: "#e879f9" },
  { id: "policy", label: "Policy & approvals", color: "text-limit", hex: "#fb923c" },
  { id: "control", label: "Control", color: "text-dim", hex: "#9aa8a1" },
];

export function categoryOf(type: string): EventCategory {
  if (type.startsWith("agent.turn") || type === "agent.nudged") return "model";
  if (type.startsWith("tool")) return "tools";
  if (type.startsWith("agent.") || type === "wait.resolved") return "team";
  if (type.startsWith("artifact") || type.startsWith("review") || type.startsWith("final")) return "delivery";
  if (type.startsWith("budget")) return "budget";
  if (type.startsWith("policy") || type.startsWith("approval")) return "policy";
  return "control";
}

const clip = (s: unknown, n = 140) => {
  const t = typeof s === "string" ? s : JSON.stringify(s ?? "");
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export function describeEvent(e: EventRecord, name: (id?: string | null) => string): string {
  const d = e.data ?? {};
  switch (e.type) {
    case "agent.spawned":
      return d.parentId ? `${name(d.parentId)} spawned ${d.name} as ${d.role} (budget ${usd(d.budgetUsd)})` : `Coordinator ${d.name} created (budget ${usd(d.budgetUsd)})`;
    case "agent.turn_started":
      return `Model turn ${d.turn} started · reserved ${usd(d.reservedUsd)}`;
    case "agent.turn":
      return `Turn ${d.turn} · ${d.finishReason} · ${usd(d.costUsd)} · ${tokens(d.usage?.inputTokens)} in / ${tokens(d.usage?.outputTokens)} out${d.toolCalls?.length ? ` → ${d.toolCalls.join(", ")}` : ""}`;
    case "agent.nudged":
      return `Nudged: ${d.reason}`;
    case "agent.finished":
      return `Finished: ${clip(d.result)}`;
    case "agent.failed":
      return `Failed: ${clip(d.reason)}`;
    case "agent.stopped":
      return `Stopped (${d.status}): ${clip(d.reason)}`;
    case "tool.call":
      return `${d.decision === "denied" ? "DENIED " : ""}${d.tool}${d.executor ? ` → ${d.executor}` : ""}${d.reason ? ` · ${clip(d.reason)}` : d.input ? ` ${clip(d.input, 110)}` : ""}`;
    case "tool.result":
      return `${d.tool} ${d.ok ? "ok" : "failed"}${d.exitCode !== undefined ? ` · exit ${d.exitCode}` : ""}${d.durationMs ? ` · ${duration(d.durationMs)}` : ""}${d.summary ? ` · ${clip(d.summary)}` : d.error ? ` · ${clip(d.error)}` : ""}`;
    case "tool_runner.dispatched":
      return `Isolated Tool Runner dispatched: ${(d.calls ?? []).join(", ")} (attempt ${d.attempt})`;
    case "tool_runner.abandoned":
      return `Tool batch abandoned after ${d.attempts} attempts`;
    case "tool_runner.ignored":
      return `Stale tool result ignored: ${clip(d.reason)}`;
    case "wait.resolved":
      return `Wait resolved for ${(d.waitedFor ?? []).map(name).join(", ")}${d.messages ? ` · ${d.messages} message(s)` : ""}`;
    case "artifact.created":
      return `Artifact ${d.kind} “${clip(d.title, 80)}” (${bytes(d.bytes ?? 0)})`;
    case "review.submitted":
      return `Review: ${d.verdict}${d.evidenceVerified ? " · test evidence verified" : " · no verified evidence"} on ${d.artifactId}`;
    case "final.submitted":
      return `Final delivery submitted${d.acceptedGaps ? " with gate gaps" : " · all gates passed"}`;
    case "final.blocked":
      return `Final delivery blocked: ${(d.gates ?? []).filter((g: any) => !g.passed).map((g: any) => g.name).join(", ")}`;
    case "budget.reserved":
      return `Reserved ${usd(d.usd)} worst case`;
    case "budget.denied":
      return `Budget denied (${d.scope}): needs ${usd(d.neededUsd)}, ${usd(d.remainingUsd)} left`;
    case "budget.charged_unreconciled":
      return `Charged ${usd(d.usd)} unreconciled reservation`;
    case "policy.denied":
      return `Policy denied ${d.action}: ${clip(d.reason)}`;
    case "approval.requested":
      return `Approval requested (${d.kind}): ${clip(d.justification)}`;
    case "approval.decided":
      return `Approval ${d.decision} by ${d.by}`;
    case "command.applied":
      return `Command ${d.type} applied (${d.by})`;
    case "command.rejected":
      return `Command rejected: ${clip(d.reason)}`;
    case "task.status":
      return `Task → ${taskTone(d.status).label}${d.reason ? ` · ${clip(d.reason)}` : ""}`;
    case "task.started":
      return "Task started";
    case "lease.acquired":
      return "Scheduler chain acquired the task lease";
    case "lease.recovered":
      return "Expired lease recovered by a new chain";
    case "chain.ended":
      return `Scheduler chain ended: ${clip(d.reason)}`;
    case "control.halted":
      return "Global halt observed";
    case "control.released":
      return "Global halt released";
    default:
      return `${e.type} ${clip(d, 120)}`;
  }
}
