export type Req = {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: string;
  json: <T = any>() => T;
  actor: string;
};

export async function readRequest(): Promise<Req> {
  const raw = await Bun.stdin.text();
  const split = raw.indexOf("\r\n\r\n");
  const headPart = split === -1 ? raw : raw.slice(0, split);
  const body = split === -1 ? "" : raw.slice(split + 4);
  const lines = headPart.split(/\r?\n/);
  const [method = "GET", target = "/"] = (lines[0] ?? "").split(" ");
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  const url = new URL(target, "http://local");
  return {
    method: method.toUpperCase(),
    path: url.pathname,
    query: url.searchParams,
    headers,
    body,
    json: <T,>() => JSON.parse(body || "{}") as T,
    actor: headers["x-3b-authenticated-email"] || "demo.operator@example.com",
  };
}

export function respond(status: number, payload: unknown, extraHeaders: Record<string, string> = {}) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  const text: Record<number, string> = { 200: "OK", 201: "Created", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed", 409: "Conflict", 500: "Internal Server Error" };
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(Buffer.byteLength(body)),
    "Cache-Control": "no-store",
    ...extraHeaders,
  };
  const head = [`HTTP/1.1 ${status} ${text[status] ?? "OK"}`, ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`), "", ""].join("\r\n");
  process.stdout.write(head + body);
}

export function fail(status: number, message: string): never {
  respond(status, { error: message });
  process.exit(0);
}
