import { box, claim, isRunning, models, terminate } from "./devbox";
import { getBox, getSession, HttpError, listSessions, saveBox, saveSession, type Session } from "./store";

const REPOS = ["tines/3B", "tines/tines", "tines/devtools"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

type Status = { state: "running" | "success" | "failure" | "dead" | "gone"; run?: Record<string, unknown>; log?: string };

const id = (prefix: string) => `${prefix}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0")}`;

function requirePrompt(prompt: unknown) {
  if (typeof prompt !== "string" || !prompt.trim()) throw new HttpError(400, "A prompt is required");
  return prompt;
}

async function ensureBox() {
  const current = await getBox();
  if (current && (await isRunning(current))) return current;
  const instanceId = await claim();
  await saveBox(instanceId);
  return instanceId;
}

async function launch(session: Session, prompt: string, resume?: string) {
  await box(session.instanceId, {
    op: "launch",
    sid: session.id,
    rid: session.runId,
    repo: session.repo,
    harness: session.harness,
    model: session.model,
    effort: session.effort,
    branch: session.branch,
    resume,
    prompt,
  });
}

async function statusOf(session: Session) {
  const statuses = await box<Record<string, Status>>(session.instanceId, { op: "statuses", pairs: [[session.id, session.runId]] });
  return statuses[session.id];
}

const ops: Record<string, (body: any) => Promise<unknown>> = {
  async list() {
    const sessions = (await listSessions()).filter((s) => !s.archived);
    const instanceId = await getBox();
    const live = instanceId && (await isRunning(instanceId)) ? instanceId : undefined;
    const onBox = sessions.filter((s) => s.instanceId === live);
    const statuses: Record<string, Status> = onBox.length
      ? await box(live!, { op: "statuses", pairs: onBox.map((s) => [s.id, s.runId]) })
      : {};
    return {
      box: live ?? null,
      repos: REPOS,
      efforts: EFFORTS,
      sessions: sessions.map((s) => ({ ...s, status: statuses[s.id] ?? { state: "gone" } })),
    };
  },

  async create({ repo, branch, harness, model, effort, prompt }) {
    if (!REPOS.includes(repo)) throw new HttpError(400, "Unknown repo");
    if (harness !== "claude" && harness !== "codex") throw new HttpError(400, "Unknown harness");
    if (typeof model !== "string" || !model) throw new HttpError(400, "A model is required");
    if (effort && !EFFORTS.includes(effort)) throw new HttpError(400, "Unknown effort");
    requirePrompt(prompt);
    const sessionId = id("a");
    const session: Session = {
      id: sessionId,
      title: prompt.trim().split("\n")[0].slice(0, 80),
      repo,
      branch: branch?.trim() || undefined,
      harness,
      model,
      effort: effort || undefined,
      instanceId: await ensureBox(),
      runId: id("r"),
      createdAt: new Date().toISOString(),
    };
    await launch(session, prompt);
    await saveSession(session);
    return session;
  },

  async send({ id: sessionId, prompt }) {
    requirePrompt(prompt);
    const session = await getSession(sessionId);
    const status = await statusOf(session);
    if (status.state === "running") throw new HttpError(409, "The agent is still working");
    if (status.state === "gone") throw new HttpError(409, "This session’s devbox is gone");
    const resume = (status.run?.harness_session_id as string | undefined) || undefined;
    const next = { ...session, runId: id("r") };
    await launch(next, prompt, resume);
    await saveSession(next);
    return next;
  },

  async poll({ id: sessionId, offset }) {
    const session = await getSession(sessionId);
    if (!(await isRunning(session.instanceId))) return { size: 0, next: offset, lines: [], status: { state: "gone" } };
    return box(session.instanceId, { op: "poll", sid: session.id, rid: session.runId, offset: Number(offset) || 0 });
  },

  async stop({ id: sessionId }) {
    const session = await getSession(sessionId);
    return box(session.instanceId, { op: "stop", sid: session.id });
  },

  async diff({ id: sessionId }) {
    const session = await getSession(sessionId);
    return box(session.instanceId, { op: "diff", sid: session.id });
  },

  async rename({ id: sessionId, title }) {
    const session = await getSession(sessionId);
    if (typeof title !== "string" || !title.trim()) throw new HttpError(400, "A title is required");
    const next = { ...session, title: title.trim().slice(0, 120) };
    await saveSession(next);
    return next;
  },

  async archive({ id: sessionId }) {
    const session = await getSession(sessionId);
    await saveSession({ ...session, archived: true });
    return { ok: true };
  },

  models,

  async release() {
    const instanceId = await getBox();
    if (instanceId) await terminate(instanceId);
    await saveBox(undefined);
    return { ok: true };
  },
};

async function readRequest() {
  const raw = Buffer.from(await Bun.stdin.arrayBuffer());
  const split = raw.indexOf("\r\n\r\n");
  const [method] = raw.subarray(0, split).toString().split(" ");
  const body = raw.subarray(split + 4).toString();
  return { method, body: body ? JSON.parse(body) : {} };
}

function respond(status: number, payload: unknown) {
  const json = JSON.stringify(payload);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status < 400 ? "OK" : "Error"}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`,
  );
}

try {
  const { method, body } = await readRequest();
  const op = method === "GET" ? ops.list : ops[body.op];
  if (!op) throw new HttpError(400, "Unknown op");
  respond(200, await op(body));
} catch (e) {
  console.error(e);
  respond(e instanceof HttpError ? e.status : 500, { error: e instanceof Error ? e.message : String(e) });
}
