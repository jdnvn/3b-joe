// Thin client for the two backend routes. Reads go to the read-only Mission API;
// every change goes to Mission Commands as JSON with the x-amc-request header,
// which the server requires so other sites cannot ride a signed-in session.
declare global {
  interface Window {
    __AMC__: { api: string; routePath: string };
  }
}

const base = () => window.__AMC__?.api ?? "/mission-control-api";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function parse<T>(r: Response): Promise<T> {
  const text = await r.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // A non-JSON answer is almost always the sign-in page after a session expired.
    throw new ApiError(r.ok ? "Your session may have expired. Reload the page to sign in again." : `HTTP ${r.status}`, r.status || 0);
  }
  if (!r.ok) throw new ApiError(body?.error ?? `HTTP ${r.status}`, r.status);
  return body as T;
}

export async function getState<T>(params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`${base()}/state?${new URLSearchParams(params)}`, {
    credentials: "same-origin",
    headers: { accept: "application/json" },
    cache: "no-store",
    signal,
  });
  return parse<T>(r);
}

export type CommandResult = {
  ok: boolean;
  taskId?: string;
  commandId?: string;
  haltId?: string;
  notes?: string[];
  appliesAt?: string;
  error?: string;
};

export async function sendCommand(body: Record<string, unknown>): Promise<CommandResult> {
  const r = await fetch(`${base()}/commands`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "x-amc-request": "1", accept: "application/json" },
    body: JSON.stringify(body),
  });
  return parse<CommandResult>(r);
}
