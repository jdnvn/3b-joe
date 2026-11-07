import { appendFile, mkdir, readdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { Command, EventRecord, TaskSpec, TaskState } from "./types";

export const ROOT = "/storage/amc";
const ID = /^[a-zA-Z0-9_-]{1,64}$/;

export function safeId(id: unknown): string {
  if (typeof id !== "string" || !ID.test(id)) throw new Error("invalid id");
  return id;
}

export const paths = {
  task: (t: string) => `${ROOT}/tasks/${safeId(t)}`,
  spec: (t: string) => `${paths.task(t)}/task.json`,
  state: (t: string) => `${paths.task(t)}/state.json`,
  events: (t: string) => `${paths.task(t)}/events.ndjson`,
  commands: (t: string) => `${paths.task(t)}/commands`,
  transcript: (t: string, a: string) => `${paths.task(t)}/agents/${safeId(a)}.jsonl`,
  workspace: (t: string, a: string) => `${paths.task(t)}/workspaces/${safeId(a)}.tgz`,
  artifact: (t: string, id: string) => `${paths.task(t)}/artifacts/${safeId(id)}.txt`,
  halts: () => `${ROOT}/control/halts`,
};

export async function readJson<T>(path: string): Promise<T | null> {
  const file = Bun.file(path);
  if (!(await file.exists())) return null;
  return JSON.parse(await file.text()) as T;
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  await writeFile(tmp, JSON.stringify(value));
  await rename(tmp, path);
}

export async function writeText(path: string, text: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

export async function readSpec(taskId: string): Promise<TaskSpec | null> {
  return readJson<TaskSpec>(paths.spec(taskId));
}

export async function readState(taskId: string): Promise<TaskState | null> {
  return readJson<TaskState>(paths.state(taskId));
}

export async function listCommands(taskId: string): Promise<Command[]> {
  let names: string[];
  try {
    names = await readdir(paths.commands(taskId));
  } catch {
    return [];
  }
  const out: Command[] = [];
  for (const name of names.filter((n) => n.endsWith(".json")).sort().slice(-500)) {
    const cmd = await readJson<Command>(`${paths.commands(taskId)}/${name}`);
    if (cmd && typeof cmd.id === "string") out.push(cmd);
  }
  return out;
}

export async function latestHalt(): Promise<{ id: string; action: string; by: string; at: number } | null> {
  let names: string[];
  try {
    names = (await readdir(paths.halts())).filter((n) => n.endsWith(".json")).sort();
  } catch {
    return null;
  }
  const last = names.at(-1);
  return last ? readJson(`${paths.halts()}/${last}`) : null;
}

const RUN = { runId: process.env._3B_RUN_ID ?? "", execId: process.env._3B_EXEC_ID ?? "" };

export function execRef() {
  return RUN;
}

// Events are buffered during a tick and appended once by the lease holder, so
// the history and state publish together from the same execution.
export class EventLog {
  private buffer: EventRecord[] = [];
  constructor(private state: TaskState) {}
  add(type: string, data?: Record<string, unknown>, agentId?: string) {
    this.state.eventSeq += 1;
    this.buffer.push({ seq: this.state.eventSeq, at: Date.now(), type, agentId, data, exec: RUN });
  }
  async flush() {
    if (!this.buffer.length) return;
    const path = paths.events(this.state.taskId);
    await mkdir(dirname(path), { recursive: true });
    await appendFile(path, this.buffer.map((e) => JSON.stringify(e)).join("\n") + "\n");
    this.buffer = [];
  }
}
