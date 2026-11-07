import { mkdir, readdir } from "node:fs/promises";

const ROOT = "/storage/ade";

export interface Session {
  id: string;
  title: string;
  repo: string;
  branch?: string;
  harness: "claude" | "codex";
  model: string;
  effort?: string;
  instanceId: string;
  runId: string;
  createdAt: string;
  archived?: boolean;
}

export async function listSessions(): Promise<Session[]> {
  const names = await readdir(`${ROOT}/sessions`).catch(() => []);
  const sessions = await Promise.all(names.map((n) => Bun.file(`${ROOT}/sessions/${n}`).json()));
  return sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getSession(id: string): Promise<Session> {
  if (!/^a-[0-9a-f]{8}$/.test(id)) throw new HttpError(400, "Invalid session ID");
  const file = Bun.file(`${ROOT}/sessions/${id}.json`);
  if (!(await file.exists())) throw new HttpError(404, "No such session");
  return file.json();
}

export async function saveSession(session: Session) {
  await mkdir(`${ROOT}/sessions`, { recursive: true });
  await Bun.write(`${ROOT}/sessions/${session.id}.json`, JSON.stringify(session, null, 2));
}

export async function getBox(): Promise<string | undefined> {
  const file = Bun.file(`${ROOT}/box.json`);
  return (await file.exists()) ? (await file.json()).instanceId : undefined;
}

export async function saveBox(instanceId: string | undefined) {
  await Bun.write(`${ROOT}/box.json`, JSON.stringify({ instanceId }));
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
