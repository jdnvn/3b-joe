// Shared shapes for mission control. task.json is written once by the Mission
// Commands step (trusted, validated); state.json, events.ndjson, transcripts,
// workspaces and artifacts under tasks/<id>/ are owned by the Team Runtime chain
// that holds the task lease. Agents never write any of these directly.

export type ExecNetwork = "open" | "disabled" | "deny";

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

export type ToolDef = {
  label: string;
  executor: "runtime" | "wait" | "approval" | "tool-runner";
  risk: string;
  description: string;
};

export type Catalog = {
  version: string;
  model: {
    id: string;
    pricingUsdPerMTok: { input: number; output: number; cacheRead: number; cacheWrite: number };
    pricingSource: string;
    maxOutputTokensPerTurn: number;
  };
  hardLimits: Record<string, number>;
  tools: Record<string, ToolDef>;
  profiles: Record<string, { label: string; description: string; tools: string[]; canSpawn: string[] }>;
  roles: Record<string, { label: string; profile: string; effort: string; summary: string }>;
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

export type Usage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  reasoningTokens: number;
};

export type AgentStatus =
  | "ready"
  | "waiting"
  | "done"
  | "failed"
  | "stopped"
  | "budget_exhausted";

export type Deferred = {
  toolCallId: string;
  toolName: string;
  kind: "job" | "wait" | "approval";
  refId: string;
  input: unknown;
};

export type AgentInstance = {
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
  needsContinue: boolean;
  started: boolean;
  deferred: Deferred[];
  imported: string[];
  result?: string;
  nudges: number;
  createdAt: number;
  endedAt?: number;
  lastTurnAt?: number;
  hasWorkspace: boolean;
};

export type JobCall = { toolCallId: string; tool: string; input: Record<string, unknown> };

export type Batch = {
  id: string;
  agentId: string;
  calls: JobCall[];
  createdAt: number;
  dispatchedAt?: number;
  attempts: number;
};

export type JobRecord = {
  id: string;
  batchId: string;
  agentId: string;
  tool: string;
  summary: string;
  ok: boolean;
  exitCode?: number;
  durationMs?: number;
  at: number;
  importedAtRun: string[];
};

export type Approval = {
  id: string;
  agentId: string;
  toolCallId: string;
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

export const TERMINAL: TaskStatus[] = [
  "completed",
  "completed_unverified",
  "failed",
  "cancelled",
  "timed_out",
  "budget_exhausted",
];

export type Probe = {
  at: number;
  execId: string;
  netNamespace: boolean;
  privilegeDrop: boolean;
  processKill: boolean;
};

export type TaskState = {
  taskId: string;
  spec: TaskSpec;
  status: TaskStatus;
  statusReason?: string;
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  endedAt?: number;
  lease: { chainId: string; seq: number; expiresAt: number } | null;
  ticks: number;
  eventSeq: number;
  processedCommands: string[];
  lastHaltId?: string;
  halted: boolean;
  paused: boolean;
  spentUsd: number;
  reservedUsd: number;
  reservations: { agentId: string; usd: number; seq: number }[];
  usage: Usage;
  agents: Record<string, AgentInstance>;
  order: string[];
  batches: Batch[];
  jobs: JobRecord[];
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
  data?: Record<string, unknown>;
  exec: { runId: string; execId: string };
};

export type Command = {
  id: string;
  type: string;
  by: string;
  at: number;
  [key: string]: unknown;
};
