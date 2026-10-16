export type ParsedRequest = {
  method: string;
  path: string;
  query: URLSearchParams;
  body: string;
  headers: Record<string, string>;
};

export function parseRequest(raw: string): ParsedRequest {
  const sep = raw.match(/\r?\n\r?\n/);
  const head = sep ? raw.slice(0, sep.index!) : raw;
  const body = sep ? raw.slice(sep.index! + sep[0].length) : "";
  const [requestLine, ...headerLines] = head.split(/\r?\n/);
  const [method = "GET", target = "/"] = requestLine.split(" ");
  const url = new URL(target, "http://local");
  const headers: Record<string, string> = {};
  for (const line of headerLines) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).toLowerCase()] = line.slice(i + 1).trim();
  }
  return { method: method.toUpperCase(), path: url.pathname, query: url.searchParams, body, headers };
}

export function respond(status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  const bytes = Buffer.byteLength(body);
  process.stdout.write(
    [
      `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}`,
      "Content-Type: application/json",
      `Content-Length: ${bytes}`,
      "Cache-Control: no-store",
      "",
      body,
    ].join("\r\n")
  );
}
