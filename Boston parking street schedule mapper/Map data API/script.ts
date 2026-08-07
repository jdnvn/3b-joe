const VOLUME = "/storage/sweep_data";

const request = await Bun.stdin.text();
const requestLine = request.slice(0, request.indexOf("\r\n"));
const [method, target = "/"] = requestLine.split(" ");

const headers = new Map<string, string>();
for (const line of request.slice(request.indexOf("\r\n") + 2, request.indexOf("\r\n\r\n")).split("\r\n")) {
  const colon = line.indexOf(":");
  if (colon > 0) headers.set(line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim());
}

function respond(status: string, responseHeaders: Record<string, string>, body?: Uint8Array) {
  const lines = [`HTTP/1.1 ${status}`];
  for (const [key, value] of Object.entries(responseHeaders)) lines.push(`${key}: ${value}`);
  lines.push("", "");
  process.stdout.write(lines.join("\r\n"));
  if (body) process.stdout.write(body);
}

function json(status: string, value: unknown, extra: Record<string, string> = {}) {
  const body = new TextEncoder().encode(JSON.stringify(value));
  respond(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(body.length),
    "Access-Control-Allow-Origin": "*",
    ...extra,
  }, body);
}

if (method === "OPTIONS") {
  respond("204 No Content", {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Content-Length": "0",
  });
  process.exit(0);
}

if (method !== "GET" && method !== "HEAD") {
  json("405 Method Not Allowed", { error: "Use GET." }, { Allow: "GET, HEAD, OPTIONS" });
  process.exit(0);
}

const meta = await Bun.file(`${VOLUME}/meta.json`).json();
const etag = `"${Bun.hash(meta.generatedAt).toString(36)}"`;

if (new URL(target, "http://x").searchParams.has("meta")) {
  json("200 OK", meta, { "Cache-Control": "public, max-age=300" });
  process.exit(0);
}

const cacheHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Content-Encoding": "gzip",
  "Cache-Control": "public, max-age=3600",
  "Access-Control-Allow-Origin": "*",
  ETag: etag,
  Vary: "Accept-Encoding",
};

if (headers.get("if-none-match") === etag) {
  respond("304 Not Modified", { ...cacheHeaders, "Content-Length": "0" });
  process.exit(0);
}

const payload = new Uint8Array(await Bun.file(`${VOLUME}/segments.json.gz`).arrayBuffer());
respond("200 OK", { ...cacheHeaders, "Content-Length": String(payload.length) }, method === "HEAD" ? undefined : payload);
