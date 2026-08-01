const DIR = "/storage/pictochat";
const FILE = `${DIR}/messages.jsonl`;
const MAX_KEEP = 200;
const MAX_RETURN = 40;

const raw = await Bun.stdin.text();
const headerEnd = raw.indexOf("\r\n\r\n");
const head = headerEnd === -1 ? raw : raw.slice(0, headerEnd);
const body = headerEnd === -1 ? "" : raw.slice(headerEnd + 4);
const method = (head.split("\r\n")[0] ?? "").split(" ")[0]?.toUpperCase() ?? "GET";

function respond(status: string, payload: unknown) {
  const json = JSON.stringify(payload);
  process.stdout.write(
    `HTTP/1.1 ${status}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: ${Buffer.byteLength(json)}\r\n\r\n${json}`,
  );
}

async function readAll(): Promise<unknown[]> {
  const file = Bun.file(FILE);
  if (!(await file.exists())) return [];
  return (await file.text())
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
}

if (method === "GET") {
  const messages = await readAll();
  respond("200 OK", { messages: messages.slice(-MAX_RETURN) });
} else if (method === "POST") {
  const parsed = JSON.parse(body || "{}");
  const nickname = String(parsed.nickname ?? "").trim().slice(0, 12) || "Anon";
  const text = String(parsed.text ?? "").trim().slice(0, 140);
  const image = typeof parsed.image === "string" ? parsed.image : "";

  if (!image.startsWith("data:image/png;base64,") || image.length > 400_000) {
    respond("400 Bad Request", { error: "image must be a PNG data URI under 400KB" });
    process.exit(0);
  }

  const message = { id: crypto.randomUUID(), nickname, text, image, at: new Date().toISOString() };
  const messages = [...(await readAll()), message].slice(-MAX_KEEP);
  await Bun.write(FILE, messages.map((m) => JSON.stringify(m)).join("\n") + "\n");
  respond("200 OK", { message });
} else {
  respond("405 Method Not Allowed", { error: `unsupported method ${method}` });
}
