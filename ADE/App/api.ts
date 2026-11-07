export type State = "running" | "success" | "failure" | "dead" | "gone";

export interface Status {
  state: State;
  run?: { pr_url?: string; branch?: string; summary?: string; has_changes?: boolean };
  log?: string;
}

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
  status: Status;
}

export interface Listing {
  box: string | null;
  repos: string[];
  efforts: string[];
  sessions: Session[];
}

export interface Poll {
  size: number;
  next: number;
  lines: unknown[];
  status: Status;
}

export interface Diff {
  error?: string;
  branch: string;
  base: string;
  log: string;
  stat: string;
  untracked: string;
  patch: string;
  truncated: boolean;
}

export interface NewSession {
  repo: string;
  branch: string;
  harness: "claude" | "codex";
  model: string;
  effort: string;
  prompt: string;
}

async function call<T>(body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(window.__API__, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

export const api = {
  list: () => call<Listing>(),
  create: (s: NewSession) => call<Session>({ op: "create", ...s }),
  send: (id: string, prompt: string) => call<Session>({ op: "send", id, prompt }),
  poll: (id: string, offset: number) => call<Poll>({ op: "poll", id, offset }),
  stop: (id: string) => call({ op: "stop", id }),
  diff: (id: string) => call<Diff>({ op: "diff", id }),
  rename: (id: string, title: string) => call<Session>({ op: "rename", id, title }),
  archive: (id: string) => call({ op: "archive", id }),
  models: () => call<string[]>({ op: "models" }),
  release: () => call({ op: "release" }),
};

export const branchOf = (s: Session) => s.status.run?.branch ?? s.branch ?? `roomba/${s.id}`;

declare global {
  interface Window {
    __API__: string;
    __ROUTE_PATH__: string;
  }
}
