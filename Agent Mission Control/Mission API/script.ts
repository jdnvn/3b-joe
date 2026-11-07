// Mission API: read-only views for Mission Control.
//
// GET /mission-control-api/state?view=overview|task|transcript|artifact
// Space members only; every task view is restricted to the task's owner (the
// platform-verified x-3b-authenticated-email). Mounts the mission store
// read-only, so it can never change state — it sees the last committed version
// written by Mission Commands and the Team Runtime.
import { readdir, stat } from "node:fs/promises";
import catalogFile from "./policy.json";

const ROOT = "/storage/amc";
const ID = /^[a-zA-Z0-9_-]{1,64}$/;
const TERMINAL = ["completed", "completed_unverified", "failed", "cancelled", "timed_out", "budget_exhausted"];
const STALL_MS = 6 * 60_000;

type Any = Record<string, any>;

// ---------- HTTP ----------

function parseRequest(raw: string) {
  const sep = raw.indexOf("\r\n\r\n");
  const head = sep >= 0 ? raw.slice(0, sep) : raw;
  const [start = "", ...lines] = head.split("\r\n");
  const [method = "", target = "/"] = start.split(" ");
  const headers: Record<string, string> = {};
  for (const line of lines) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  const url = new URL(target, "http://local");
  return { method: method.toUpperCase(), query: url.searchParams, headers };
}

const REASON: Record<number, string> = { 200: "OK", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed" };
function respond(status: number, body: unknown): never {
  const json = JSON.stringify(body);
  process.stdout.write(
    `HTTP/1.1 ${status} ${REASON[status] ?? "OK"}\r\nContent-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`
  );
  process.exit(0);
}

// ---------- storage ----------

async function readJson<T = Any>(path: string): Promise<T | null> {
  const f = Bun.file(path);
  if (!(await f.exists())) return null;
  try {
    return (await f.json()) as T;
  } catch {
    return null;
  }
}

async function tailText(path: string, maxBytes: number): Promise<{ text: string; truncated: boolean }> {
  const f = Bun.file(path);
  if (!(await f.exists())) return { text: "", truncated: false };
  const size = f.size;
  if (size <= maxBytes) return { text: await f.text(), truncated: false };
  const text = await f.slice(size - maxBytes, size).text();
  // Drop the partial first line.
  return { text: text.slice(text.indexOf("\n") + 1), truncated: true };
}

function ndjson(text: string): Any[] {
  const out: Any[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {}
  }
  return out;
}

const ownerKey = (email: string) => new Bun.CryptoHasher("sha256").update(email.toLowerCase()).digest("hex").slice(0, 32);
const taskDir = (id: string) => `${ROOT}/tasks/${id}`;

async function latestHalt(): Promise<Any | null> {
  try {
    const names = (await readdir(`${ROOT}/control/halts`)).filter((n) => n.endsWith(".json")).sort();
    return names.length ? readJson(`${ROOT}/control/halts/${names.at(-1)}`) : null;
  } catch {
    return null;
  }
}

function liveness(state: Any | null, now: number) {
  if (!state) return { stalled: false, recoverable: false, note: "queued: waiting for the scheduler to pick up the task" };
  const terminal = TERMINAL.includes(state.status);
  const deadlinePassed = now >= state.spec.policy.deadlineAt;
  if (terminal) return { stalled: false, recoverable: false, deadlinePassed };
  if (state.lease) {
    const quiet = now - state.updatedAt;
    const expired = state.lease.expiresAt <= now;
    return {
      stalled: quiet > STALL_MS,
      recoverable: expired,
      deadlinePassed,
      note: expired
        ? "the scheduler chain stopped reporting and its lease expired; Recover takes over and charges unreconciled reservations in full"
        : quiet > STALL_MS
          ? `no tick for ${Math.round(quiet / 60000)} min; Recover becomes possible when the lease expires`
          : undefined,
    };
  }
  return {
    stalled: false,
    recoverable: true,
    deadlinePassed,
    note: deadlinePassed ? "deadline passed; the task is marked timed out at its next tick" : undefined,
  };
}

// ---------- capability matrix ----------

function capabilities(probe: Any | null) {
  return [
    { id: "credential-separation", control: "Model credentials outside agent code", status: "enforced", mechanism: "Only the Team Runtime step has the model connector. Agent commands run in the Isolated Tool Runner step, which has no connectors and no volumes." },
    { id: "workspace-per-execution", control: "One agent's workspace per execution", status: "enforced", mechanism: "Each Isolated Tool Runner execution receives exactly one agent's workspace snapshot; there is no shared writable checkout. Handoffs are explicit patch/document artifacts." },
    { id: "command-timeout", control: "Command timeout kill", status: "enforced", mechanism: "Each run_command runs in its own process group and is SIGKILLed at its timeout (default 60 s, max 120 s), along with any background processes when it exits." + (probe ? ` Last probe: process-group kill ${probe.processKill ? "worked" : "FAILED"}.` : "") },
    { id: "web-allowlist", control: "web_fetch domain allowlist", status: "enforced", mechanism: "web_fetch only requests HTTPS URLs on allowlisted domains and re-checks every redirect (max 3). Agents with run_command and open network can bypass it with their own HTTP client." },
    { id: "budgets", control: "Shared task budget and per-agent limits", status: "enforced", mechanism: "Before each model request the runtime reserves its worst-case cost (full output cap, uncached input) against both budgets; unreported reservations are charged in full on recovery." },
    { id: "permissions", control: "Permission profiles and child subsets", status: "enforced", mechanism: "Every tool call is checked in code against the agent's profile, the task ceiling and its parent's tools; children can only receive a subset. Policy is a snapshot in task.json that agents cannot write." },
    { id: "delegation", control: "Concurrency, instance, depth and review-round caps", status: "enforced", mechanism: "Checked in code at spawn time and at every scheduler tick." },
    { id: "approvals", control: "Approval gates", status: "enforced", mechanism: "Extra tools and budget need the owner's decision; external side effects are refused outright because no connector-backed service exists." },
    { id: "pause-cancel", control: "Pause, cancel and stop agent", status: "cooperative", mechanism: "Applied at the next tick boundary and re-checked before every tool batch is dispatched. An in-flight model request (up to ~4.5 min) or tool batch finishes first; its results are recorded but no new work starts. Cancellation cannot undo external side effects." },
    { id: "halt-all", control: "Global halt", status: "cooperative", mechanism: "Every task checks the latest halt record at each tick. Same limits as pause." },
    { id: "network-deny", control: "Per-agent network deny for commands", status: "unavailable", mechanism: `3B steps cannot create network namespaces or per-execution egress rules (tenant rules are tenant-wide). Tasks set to "deny" refuse run_command (fail closed).` + (probe ? ` Last probe: network namespace ${probe.netNamespace ? "available" : "unavailable"}, privilege drop ${probe.privilegeDrop ? "available" : "unavailable"}.` : "") },
    { id: "hard-kill", control: "Hard kill of in-flight executions or model requests", status: "unavailable", mechanism: "3B exposes no API to cancel a running execution. Work stops at the next tick boundary or at the step timeout (300 s)." },
    { id: "token-streaming", control: "Token streaming for background agents", status: "unavailable", mechanism: "Background executions publish when they finish; Mission Control shows each completed turn, tool call and result, refreshed every few seconds." },
    { id: "external-actions", control: "Push, merge, deploy", status: "unavailable", mechanism: "No repository or deployment connector is configured, so these actions are refused automatically. Deliverables are patch and document artifacts you apply yourself." },
    { id: "private-network", control: "Private network / tunnel access", status: "observed", mechanism: "Probe requests to private tunnel addresses were refused (403) and no tunnel networks are visible to this workflow. This is platform behaviour, not a control this app enforces." },
    { id: "tool-runner-trust", control: "Integrity of tool results", status: "limited", mechanism: "Code an agent runs shares the Isolated Tool Runner execution with the runner script (root, zero capabilities), so it could forge its own batch's results. Results are treated as data about that agent's work, never as authority over policy." },
  ];
}

// ---------- views ----------

async function overview(me: string) {
  const now = Date.now();
  let ids: string[] = [];
  try {
    ids = (await readdir(`${ROOT}/owners/${ownerKey(me)}`)).filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5));
  } catch {}
  const tasks: Any[] = [];
  let probe: Any | null = null;
  for (const id of ids.filter((x) => ID.test(x))) {
    const state = await readJson(`${taskDir(id)}/state.json`);
    const spec = state?.spec ?? (await readJson(`${taskDir(id)}/task.json`));
    if (!spec || spec.owner.toLowerCase() !== me.toLowerCase()) continue;
    if (state?.probe && (!probe || state.probe.at > probe.at)) probe = state.probe;
    const agents = state ? Object.values(state.agents as Any) : [];
    tasks.push({
      id,
      title: spec.title,
      kind: spec.kind,
      status: state?.status ?? "queued",
      statusReason: state?.statusReason,
      createdAt: spec.createdAt,
      updatedAt: state?.updatedAt ?? spec.createdAt,
      deadlineAt: spec.policy.deadlineAt,
      budgetUsd: spec.policy.budgetUsd,
      spentUsd: state?.spentUsd ?? 0,
      reservedUsd: state?.reservedUsd ?? 0,
      agents: agents.length,
      activeAgents: agents.filter((a: Any) => a.status === "ready" || a.status === "waiting").length,
      pendingApprovals: (state?.approvals ?? []).filter((a: Any) => a.status === "pending").length,
      paused: !!state?.paused,
      ...liveness(state, now),
    });
  }
  tasks.sort((a, b) => b.createdAt - a.createdAt);
  respond(200, {
    me,
    now,
    halt: await latestHalt(),
    tasks: tasks.slice(0, 200),
    catalog: {
      version: catalogFile.version,
      model: catalogFile.model,
      defaults: catalogFile.defaults,
      hardLimits: catalogFile.hardLimits,
      tools: catalogFile.tools,
      profiles: catalogFile.profiles,
      roles: catalogFile.roles,
      approvalCapabilities: catalogFile.approvalCapabilities,
      unavailableActions: catalogFile.unavailableActions,
    },
    capabilities: capabilities(probe),
    probe,
  });
}

async function ownedState(me: string, id: string) {
  if (!ID.test(id)) respond(400, { error: "invalid taskId" });
  const spec = await readJson(`${taskDir(id)}/task.json`);
  if (!spec) respond(404, { error: "task not found" });
  if (spec!.owner.toLowerCase() !== me.toLowerCase()) respond(403, { error: "only the task owner can view this task" });
  return { spec: spec!, state: await readJson(`${taskDir(id)}/state.json`) };
}

async function taskView(me: string, id: string, since: number) {
  const now = Date.now();
  const { spec, state } = await ownedState(me, id);
  const { text, truncated } = await tailText(`${taskDir(id)}/events.ndjson`, 1_500_000);
  const all = ndjson(text);
  const events = all.filter((e) => e.seq > since).slice(-1500);
  const processed = new Set<string>(state?.processedCommands ?? []);
  const pendingCommands: Any[] = [];
  try {
    const names = (await readdir(`${taskDir(id)}/commands`)).filter((n) => n.endsWith(".json")).sort().slice(-200);
    for (const n of names) {
      const c = await readJson(`${taskDir(id)}/commands/${n}`);
      if (c && !processed.has(c.id)) pendingCommands.push(c);
    }
  } catch {}
  const transcriptSizes: Record<string, number> = {};
  for (const agentId of state?.order ?? []) {
    transcriptSizes[agentId] = await stat(`${taskDir(id)}/agents/${agentId}.jsonl`).then((s) => s.size, () => 0);
  }
  let s: Any | null = null;
  if (state) {
    const { spec: _spec, processedCommands: _p, ...rest } = state;
    s = { ...rest, jobs: (state.jobs ?? []).slice(-400) };
  }
  respond(200, {
    now,
    spec,
    state: s,
    events,
    eventsTruncated: truncated && since === 0,
    pendingCommands,
    transcriptSizes,
    halt: await latestHalt(),
    liveness: liveness(state, now),
  });
}

async function transcriptView(me: string, id: string, agentId: string) {
  const { state } = await ownedState(me, id);
  if (!ID.test(agentId) || !state?.agents?.[agentId]) respond(404, { error: "agent not found" });
  const { text, truncated } = await tailText(`${taskDir(id)}/agents/${agentId}.jsonl`, 2_000_000);
  respond(200, { agentId, truncated, records: ndjson(text) });
}

async function artifactView(me: string, id: string, artifactId: string) {
  const { state } = await ownedState(me, id);
  const meta = (state?.artifacts ?? []).find((a: Any) => a.id === artifactId);
  if (!ID.test(artifactId) || !meta) respond(404, { error: "artifact not found" });
  const { text, truncated } = await tailText(`${taskDir(id)}/artifacts/${artifactId}.txt`, 1_000_000);
  respond(200, { artifact: meta, truncated, content: truncated ? `[showing the last 1 MB]\n${text}` : text });
}

// ---------- main ----------

const req = parseRequest(await Bun.stdin.text());
try {
  if (req.method !== "GET") respond(405, { error: "GET only" });
  const me = req.headers["x-3b-authenticated-email"];
  if (!me) respond(401, { error: "authentication required" });
  const q = req.query;
  const view = q.get("view") ?? "overview";
  if (view === "overview") await overview(me!);
  else if (view === "task") await taskView(me!, q.get("taskId") ?? "", Number(q.get("since") ?? 0) || 0);
  else if (view === "transcript") await transcriptView(me!, q.get("taskId") ?? "", q.get("agentId") ?? "");
  else if (view === "artifact") await artifactView(me!, q.get("taskId") ?? "", q.get("artifactId") ?? "");
  else respond(400, { error: "unknown view" });
} catch (e) {
  console.error(e);
  process.stdout.write("HTTP/1.1 500 Internal Server Error\r\nContent-Type: application/json\r\n\r\n{\"error\":\"internal error\"}");
  process.exit(1);
}
