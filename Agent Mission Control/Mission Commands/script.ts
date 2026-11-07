// Mission Commands: the only write path from people into mission control.
//
// POST /mission-control-api/commands, space members only. The caller is the
// platform-verified x-3b-authenticated-email. This step validates the request
// against policy.json and writes exactly one new, uniquely named file:
//   tasks/<id>/task.json (+ owner index)  for "create"
//   tasks/<id>/commands/<ts>-<rand>.json  for task commands
//   control/halts/<ts>-<rand>.json        for halt_all / release_all
// It never edits shared files, so overlapping requests cannot conflict. The
// response body carries { kick: { taskId } }; through this step's link it wakes
// the Team Runtime, which applies the command at its next tick boundary.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import catalogFile from "./policy.json";

const ROOT = "/storage/amc";
const MAX_BODY = 64 * 1024;
const ID = /^[a-zA-Z0-9_-]{1,64}$/;
const DOMAIN = /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/;

type Catalog = typeof catalogFile;
const catalog = catalogFile as Catalog;

// ---------- HTTP ----------

type Req = { method: string; path: string; headers: Record<string, string>; body: string };

function parseRequest(raw: string): Req {
  const sep = raw.indexOf("\r\n\r\n");
  const head = sep >= 0 ? raw.slice(0, sep) : raw;
  const body = sep >= 0 ? raw.slice(sep + 4) : "";
  const [start = "", ...lines] = head.split("\r\n");
  const [method = "", target = "/"] = start.split(" ");
  const headers: Record<string, string> = {};
  for (const line of lines) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return { method: method.toUpperCase(), path: target.split("?")[0] ?? "/", headers, body };
}

const REASON: Record<number, string> = { 200: "OK", 201: "Created", 202: "Accepted", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 409: "Conflict", 413: "Payload Too Large", 415: "Unsupported Media Type" };

function respond(status: number, body: Record<string, unknown>): never {
  const json = JSON.stringify(body);
  process.stdout.write(
    `HTTP/1.1 ${status} ${REASON[status] ?? "OK"}\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`
  );
  process.exit(0);
}

class Invalid extends Error {}
const fail = (msg: string): never => {
  throw new Invalid(msg);
};

// ---------- storage ----------

const rand = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
const stamp = () => Date.now().toString().padStart(15, "0");

async function writeNew(path: string, value: unknown) {
  await mkdir(dirname(path), { recursive: true });
  const file = Bun.file(path);
  if (await file.exists()) fail("duplicate record id; retry");
  await writeFile(path, JSON.stringify(value));
}

async function readJson<T>(path: string): Promise<T | null> {
  const f = Bun.file(path);
  return (await f.exists()) ? ((await f.json()) as T) : null;
}

function ownerKey(email: string) {
  return new Bun.CryptoHasher("sha256").update(email.toLowerCase()).digest("hex").slice(0, 32);
}

// ---------- validation ----------

function num(v: unknown, name: string, min: number, max: number, int = false): number {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) fail(`${name} must be a number`);
  if ((n as number) < min || (n as number) > max) fail(`${name} must be between ${min} and ${max}`);
  if (int && !Number.isInteger(n)) fail(`${name} must be a whole number`);
  return n as number;
}

function str(v: unknown, name: string, min: number, max: number): string {
  if (typeof v !== "string") fail(`${name} is required`);
  const s = (v as string).trim();
  if (s.length < min) fail(`${name} must be at least ${min} characters`);
  if (s.length > max) fail(`${name} must be at most ${max} characters`);
  return s;
}

function safeId(v: unknown, name: string): string {
  if (typeof v !== "string" || !ID.test(v)) fail(`${name} is invalid`);
  return v as string;
}

// The tools every task keeps: without them the coordinator cannot see its team
// or deliver, so removing them would only make the task fail.
const REQUIRED_TOOLS = ["team_status", "submit_final"];

function buildPolicy(p: Record<string, unknown>) {
  const d = catalog.defaults;
  const h = catalog.hardLimits;
  const pick = <T>(k: string, def: T) => (p[k] === undefined || p[k] === null || p[k] === "" ? def : p[k]);
  const budgetUsd = num(pick("budgetUsd", d.budgetUsd), "Task budget", 0.5, h.budgetUsd);
  const agentBudgetUsd = num(pick("agentBudgetUsd", d.agentBudgetUsd), "Per-agent budget", 0.25, h.agentBudgetUsd);
  if (agentBudgetUsd > budgetUsd) fail("Per-agent budget cannot exceed the task budget");
  const maxConcurrentAgents = num(pick("maxConcurrentAgents", d.maxConcurrentAgents), "Concurrent agents", 1, h.maxConcurrentAgents, true);
  const maxInstances = num(pick("maxInstances", d.maxInstances), "Agent instances", 1, h.maxInstances, true);
  const maxDepth = num(pick("maxDepth", d.maxDepth), "Delegation depth", 0, h.maxDepth, true);
  const maxReviewRounds = num(pick("maxReviewRounds", d.maxReviewRounds), "Review rounds", 0, h.maxReviewRounds, true);
  const deadlineMinutes = num(pick("deadlineMinutes", d.deadlineMinutes), "Deadline", 2, h.deadlineMinutes, true);
  const maxTurnsPerAgent = num(pick("maxTurnsPerAgent", d.maxTurnsPerAgent), "Turns per agent", 2, h.maxTurnsPerAgent, true);

  const execNetwork = pick("execNetwork", d.execNetwork);
  if (execNetwork !== "open" && execNetwork !== "disabled" && execNetwork !== "deny") fail("Code execution network must be open, disabled or deny");

  const rawDomains = Array.isArray(p.webDomains) ? p.webDomains : typeof p.webDomains === "string" ? p.webDomains.split(/[\s,]+/) : [];
  const webDomains = [...new Set(rawDomains.map((x) => String(x).trim().toLowerCase().replace(/^\*\./, "").replace(/\.$/, "")).filter(Boolean))];
  if (webDomains.length > h.webDomains) fail(`At most ${h.webDomains} web domains`);
  for (const dmn of webDomains) if (!DOMAIN.test(dmn)) fail(`"${dmn}" is not a valid domain name (no schemes, paths, IPs or ports)`);

  const known = Object.keys(catalog.tools);
  const requested = Array.isArray(p.allowedTools) ? p.allowedTools.map(String) : known;
  for (const t of requested) if (!known.includes(t)) fail(`Unknown tool ${t}`);
  const notes: string[] = [];
  let allowedTools = [...new Set([...requested, ...REQUIRED_TOOLS])];
  if (execNetwork === "disabled" && allowedTools.includes("run_command")) {
    allowedTools = allowedTools.filter((t) => t !== "run_command");
    notes.push("run_command removed: code execution is disabled");
  }
  if (webDomains.length === 0 && allowedTools.includes("web_fetch")) {
    allowedTools = allowedTools.filter((t) => t !== "web_fetch");
    notes.push("web_fetch removed: no web domains allowlisted");
  }
  if (execNetwork === "deny" && allowedTools.includes("run_command"))
    notes.push("run_command will be refused at call time: network-denied execution cannot be enforced on this platform");

  return {
    policy: {
      budgetUsd,
      agentBudgetUsd,
      maxConcurrentAgents,
      maxInstances,
      maxDepth,
      maxReviewRounds,
      deadlineAt: Date.now() + deadlineMinutes * 60_000,
      maxTurnsPerAgent,
      allowedTools,
      execNetwork,
      webDomains,
      requireReview: pick("requireReview", true) !== false,
      requireTests: pick("requireTests", true) !== false,
    },
    notes,
  };
}

// ---------- commands ----------

async function create(owner: string, b: Record<string, unknown>) {
  const title = str(b.title, "Title", 3, 160);
  const goal = str(b.goal, "Goal", 10, 20_000);
  const kind = b.kind === "general" ? "general" : "coding";
  const { policy, notes } = buildPolicy((b.policy ?? {}) as Record<string, unknown>);
  // Review and test delivery gates apply to patch artifacts of coding tasks.
  if (kind === "general" && (policy.requireReview || policy.requireTests)) notes.push("review and test gates apply to coding tasks only");
  const id = `t_${Date.now().toString(36)}${rand().slice(0, 6)}`;
  const createdAt = Date.now();
  const spec = {
    id,
    owner,
    title,
    goal,
    kind,
    createdAt,
    policy,
    // A snapshot of the catalog: later edits to policy.json never change the
    // rules of a task that is already running.
    catalog: {
      version: catalog.version,
      model: catalog.model,
      hardLimits: catalog.hardLimits,
      tools: catalog.tools,
      profiles: catalog.profiles,
      roles: catalog.roles,
    },
  };
  await writeNew(`${ROOT}/tasks/${id}/task.json`, spec);
  await writeNew(`${ROOT}/owners/${ownerKey(owner)}/${id}.json`, { taskId: id, title, createdAt });
  await writeNew(`${ROOT}/tasks/${id}/commands/${stamp()}-${rand()}.json`, { id: `cmd_${rand()}`, type: "create", by: owner, at: createdAt });
  respond(201, { ok: true, taskId: id, notes, kick: { taskId: id } });
}

type StateLite = { status: string; lease: { expiresAt: number } | null; updatedAt: number; approvals?: { id: string; status: string }[]; agents?: Record<string, unknown> };

async function taskCommand(owner: string, type: string, b: Record<string, unknown>) {
  const taskId = safeId(b.taskId, "taskId");
  const spec = await readJson<{ owner: string }>(`${ROOT}/tasks/${taskId}/task.json`);
  if (!spec) respond(404, { ok: false, error: "task not found" });
  if (spec!.owner.toLowerCase() !== owner.toLowerCase()) respond(403, { ok: false, error: "only the task owner can control this task" });
  const state = await readJson<StateLite>(`${ROOT}/tasks/${taskId}/state.json`);
  const extra: Record<string, unknown> = {};
  const notes: string[] = [];
  switch (type) {
    case "pause":
    case "resume":
    case "cancel":
      break;
    case "recover":
      if (state?.lease && state.lease.expiresAt > Date.now())
        notes.push(`A scheduler chain still holds the lease until ${new Date(state.lease.expiresAt).toISOString()}; recovery takes over only after it expires.`);
      break;
    case "stop_agent":
      extra.agentId = safeId(b.agentId, "agentId");
      if (state?.agents && !state.agents[extra.agentId as string]) fail("unknown agent");
      break;
    case "decide": {
      extra.approvalId = safeId(b.approvalId, "approvalId");
      if (b.decision !== "approve" && b.decision !== "deny") fail("decision must be approve or deny");
      extra.decision = b.decision;
      if (b.answer !== undefined && b.answer !== null && b.answer !== "") extra.answer = str(b.answer, "Answer", 1, 4000);
      const ap = state?.approvals?.find((a) => a.id === extra.approvalId);
      if (state && (!ap || ap.status !== "pending")) fail("that approval is not pending");
      break;
    }
    case "message":
      extra.text = str(b.text, "Message", 1, 8000);
      break;
    default:
      fail(`unknown command ${type}`);
  }
  const at = Date.now();
  const id = `cmd_${rand()}`;
  await writeNew(`${ROOT}/tasks/${taskId}/commands/${stamp()}-${rand()}.json`, { id, type, by: owner, at, ...extra });
  respond(202, {
    ok: true,
    commandId: id,
    taskId,
    appliesAt: "next scheduler tick (cooperative: in-flight model requests and commands finish first)",
    notes,
    kick: { taskId },
  });
}

async function halt(owner: string, action: "halt" | "release") {
  const id = `halt_${rand()}`;
  await writeNew(`${ROOT}/control/halts/${stamp()}-${rand()}.json`, { id, action, by: owner, at: Date.now() });
  respond(202, {
    ok: true,
    haltId: id,
    action,
    scope: "all tasks in this space",
    appliesAt:
      action === "halt"
        ? "each task's next scheduler tick; idle tasks see it when next woken. In-flight model requests and commands are not killed."
        : "halted tasks stay halted until their owner presses Resume",
  });
}

// ---------- main ----------

const raw = await Bun.stdin.text();
const req = parseRequest(raw);
try {
  if (req.method !== "POST") respond(405, { ok: false, error: "POST only" });
  const owner = req.headers["x-3b-authenticated-email"];
  if (!owner) respond(401, { ok: false, error: "authentication required" });
  // A custom header cannot be sent cross-site without a CORS preflight, which
  // this route never grants, so browser sessions cannot be ridden by other sites.
  if (req.headers["x-amc-request"] !== "1") respond(403, { ok: false, error: "missing x-amc-request header" });
  if (!/application\/json/i.test(req.headers["content-type"] ?? "")) respond(415, { ok: false, error: "send application/json" });
  if (Buffer.byteLength(req.body) > MAX_BODY) respond(413, { ok: false, error: "request too large" });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(req.body || "{}");
  } catch {
    respond(400, { ok: false, error: "invalid JSON" });
  }
  const type = String(body!.type ?? "");
  if (type === "create") await create(owner!, body!);
  else if (type === "halt_all") await halt(owner!, "halt");
  else if (type === "release_all") await halt(owner!, "release");
  else await taskCommand(owner!, type, body!);
} catch (e) {
  if (e instanceof Invalid) respond(400, { ok: false, error: e.message });
  console.error(e);
  process.stdout.write("HTTP/1.1 500 Internal Server Error\r\nContent-Type: application/json\r\n\r\n{\"ok\":false,\"error\":\"internal error\"}");
  process.exit(1);
}
