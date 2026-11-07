// Shapes returned by the Mission API (GET /mission-control-api/state).
// They mirror Team Runtime's amc/types.ts; fields the UI does not use are omitted.

export type ExecNetwork = "open" | "disabled" | "deny";

export type Usage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  reasoningTokens: number;
};

export type ToolDef = { label: string; executor: "runtime" | "wait" | "approval" | "tool-runner"; risk: string; description: string };

export type Catalog = {
  version: string;
  model: { id: string; pricingUsdPerMTok: Record<string, number>; pricingSource: string; maxOutputTokensPerTurn: number };
  defaults?: Record<string, number | string>;
  hardLimits: Record<string, number>;
  tools: Record<string, ToolDef>;
  profiles: Record<string, { label: string; description: string; tools: string[]; canSpawn: string[] }>;
  roles: Record<string, { label: string; profile: string; effort: string; summary: string }>;
  approvalCapabilities?: Record<string, string>;
  unavailableActions?: { id: string; label: string; reason: string }[];
};

export type TaskPolicy = {
  budgetUsd: number;
  agentBudgetUsd: number;
  maxConcurrentAgents: number;
  maxInstances: number;
  maxDepth: number;
  maxReviewRounds: number;
  deadlineAt: number;
  maxTurnsPerAgent: number;
  allowedTools: string[];
  execNetwork: ExecNetwork;
  webDomains: string[];
  requireReview: boolean;
  requireTests: boolean;
};

export type TaskSpec = {
  id: string;
  owner: string;
  title: string;
  goal: string;
  kind: "coding" | "general";
  createdAt: number;
  policy: TaskPolicy;
  catalog: Catalog;
};

export type AgentStatus = "ready" | "waiting" | "done" | "failed" | "stopped" | "budget_exhausted";

export type Agent = {
  id: string;
  name: string;
  role: string;
  profile: string;
  persona?: string;
  parentId: string | null;
  depth: number;
  assignment: string;
  status: AgentStatus;
  statusReason?: string;
  tools: string[];
  ceiling: string[];
  grants: string[];
  budgetUsd: number;
  spentUsd: number;
  turns: number;
  usage: Usage;
  revisionRounds: number;
  inbox: { from: string; text: string; at: number }[];
  deferred: { toolCallId: string; toolName: string; kind: string; refId: string }[];
  imported: string[];
  result?: string;
  createdAt: number;
  endedAt?: number;
  lastTurnAt?: number;
  hasWorkspace: boolean;
};

export type Job = {
  id: string;
  batchId: string;
  agentId: string;
  tool: string;
  summary: string;
  ok: boolean;
  exitCode?: number;
  durationMs?: number;
  at: number;
};

export type Approval = {
  id: string;
  agentId: string;
  kind: "tool" | "budget" | "external" | "question";
  request: Record<string, unknown>;
  justification: string;
  status: "pending" | "approved" | "denied" | "expired";
  createdAt: number;
  decidedAt?: number;
  decidedBy?: string;
  answer?: string;
  note?: string;
};

export type Artifact = {
  id: string;
  agentId: string;
  kind: "patch" | "document";
  title: string;
  description: string;
  bytes: number;
  files: string[];
  basedOn: string[];
  createdAt: number;
};

export type Review = {
  id: string;
  artifactId: string;
  reviewerId: string;
  verdict: "approve" | "request_changes" | "reject";
  summary: string;
  findings: { severity: string; detail: string }[];
  evidenceJobIds: string[];
  evidenceVerified: boolean;
  evidenceNote: string;
  at: number;
};

export type FinalDelivery = {
  at: number;
  summary: string;
  artifactIds: string[];
  gates: { name: string; passed: boolean; detail: string }[];
  acceptedGaps: boolean;
};

export type TaskStatus =
  | "queued"
  | "running"
  | "waiting"
  | "paused"
  | "halted"
  | "completed"
  | "completed_unverified"
  | "failed"
  | "cancelled"
  | "timed_out"
  | "budget_exhausted";

export const TERMINAL: string[] = ["completed", "completed_unverified", "failed", "cancelled", "timed_out", "budget_exhausted"];

export type Probe = { at: number; execId: string; netNamespace: boolean; privilegeDrop: boolean; processKill: boolean };

export type TaskState = {
  taskId: string;
  status: TaskStatus;
  statusReason?: string;
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  endedAt?: number;
  lease: { chainId: string; seq: number; expiresAt: number } | null;
  ticks: number;
  eventSeq: number;
  halted: boolean;
  paused: boolean;
  spentUsd: number;
  reservedUsd: number;
  usage: Usage;
  agents: Record<string, Agent>;
  order: string[];
  batches: { id: string; agentId: string; calls: { tool: string }[]; createdAt: number; dispatchedAt?: number; attempts: number }[];
  jobs: Job[];
  approvals: Approval[];
  artifacts: Artifact[];
  reviews: Review[];
  finals: FinalDelivery[];
  probe?: Probe;
  lastExec?: { runId: string; execId: string; at: number };
};

export type EventRecord = {
  seq: number;
  at: number;
  type: string;
  agentId?: string;
  data?: Record<string, any>;
  exec: { runId: string; execId: string };
};

export type Liveness = { stalled: boolean; recoverable: boolean; deadlinePassed?: boolean; note?: string };

export type Halt = { id: string; action: "halt" | "release"; by: string; at: number } | null;

export type Capability = {
  id: string;
  control: string;
  status: "enforced" | "cooperative" | "limited" | "observed" | "unavailable";
  mechanism: string;
};

export type TaskSummary = {
  id: string;
  title: string;
  kind: "coding" | "general";
  status: TaskStatus;
  statusReason?: string;
  createdAt: number;
  updatedAt: number;
  deadlineAt: number;
  budgetUsd: number;
  spentUsd: number;
  reservedUsd: number;
  agents: number;
  activeAgents: number;
  pendingApprovals: number;
  paused: boolean;
} & Liveness;

export type Overview = {
  me: string;
  now: number;
  halt: Halt;
  tasks: TaskSummary[];
  catalog: Catalog;
  capabilities: Capability[];
  probe: Probe | null;
};

export type TaskBundle = {
  now: number;
  spec: TaskSpec;
  state: TaskState | null;
  events: EventRecord[];
  eventsTruncated: boolean;
  pendingCommands: { id: string; type: string; at: number; by: string }[];
  transcriptSizes: Record<string, number>;
  halt: Halt;
  liveness: Liveness;
};

export type TranscriptPart =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "tool-call"; toolCallId: string; toolName: string; input: unknown }
  | { type: "tool-result"; toolCallId: string; toolName: string; output: unknown }
  | { type: string; [k: string]: unknown };

export type TranscriptRecord =
  | { kind: "message"; at: number; message: { role: "system" | "user" | "assistant" | "tool"; content: string | TranscriptPart[] } }
  | { kind: "usage"; at: number; turn: number; usage: Usage };
