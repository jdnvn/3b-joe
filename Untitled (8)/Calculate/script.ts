const raw = await Bun.stdin.text();
const headerEnd = raw.indexOf("\r\n\r\n");
const head = headerEnd === -1 ? raw : raw.slice(0, headerEnd);
const body = headerEnd === -1 ? "" : raw.slice(headerEnd + 4);
const method = head.split("\r\n")[0]?.split(" ")[0] ?? "GET";

function respond(status: number, payload: unknown) {
  const json = JSON.stringify(payload);
  process.stdout.write(
    [
      `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Bad Request"}`,
      "Content-Type: application/json",
      `Content-Length: ${Buffer.byteLength(json)}`,
      "",
      json,
    ].join("\r\n"),
  );
}

const ops: Record<string, (a: number, b: number) => number> = {
  add: (a, b) => a + b,
  subtract: (a, b) => a - b,
  multiply: (a, b) => a * b,
  divide: (a, b) => a / b,
};

if (method !== "POST") {
  respond(405, { error: "Use POST with a JSON body: { a, b, op }" });
  process.exit(0);
}

let parsed: { a?: unknown; b?: unknown; op?: unknown };
try {
  parsed = JSON.parse(body || "{}");
} catch {
  respond(400, { error: "Body must be valid JSON" });
  process.exit(0);
}

const { a, b, op } = parsed;
if (typeof a !== "number" || typeof b !== "number") {
  respond(400, { error: "Fields 'a' and 'b' must be numbers" });
  process.exit(0);
}
if (typeof op !== "string" || !(op in ops)) {
  respond(400, { error: `Field 'op' must be one of: ${Object.keys(ops).join(", ")}` });
  process.exit(0);
}
if (op === "divide" && b === 0) {
  respond(400, { error: "Cannot divide by zero" });
  process.exit(0);
}

respond(200, { a, b, op, result: ops[op](a, b) });
