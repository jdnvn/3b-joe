const VOLUME = "/storage/sweep_data";

const request = await Bun.stdin.text();
const method = request.slice(0, request.indexOf(" "));

function respond(status: string, headers: Record<string, string>, body?: Uint8Array) {
  const lines = [`HTTP/1.1 ${status}`];
  for (const [key, value] of Object.entries(headers)) lines.push(`${key}: ${value}`);
  lines.push("", "");
  process.stdout.write(lines.join("\r\n"));
  if (body) process.stdout.write(body);
}

if (method !== "GET" && method !== "HEAD") {
  const body = new TextEncoder().encode(JSON.stringify({ error: "Use GET." }));
  respond("405 Method Not Allowed", {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(body.length),
    Allow: "GET, HEAD",
  }, body);
  process.exit(0);
}

const review = JSON.parse(
  new TextDecoder().decode(Bun.gunzipSync(await Bun.file(`${VOLUME}/review.json.gz`).bytes())),
);
const dataset = JSON.parse(
  new TextDecoder().decode(Bun.gunzipSync(await Bun.file(`${VOLUME}/segments.json.gz`).bytes())),
);
const meta = await Bun.file(`${VOLUME}/meta.json`).json();
const report = await Bun.file(`${VOLUME}/match_report.json`).json().catch(() => null);

const payload = Bun.gzipSync(
  new TextEncoder().encode(
    JSON.stringify({
      generatedAt: review.generatedAt,
      meta,
      problemStreets: report?.streets ?? [],
      schedules: dataset.schedules,
      items: review.items,
    }),
  ),
);

respond("200 OK", {
  "Content-Type": "application/json; charset=utf-8",
  "Content-Encoding": "gzip",
  "Cache-Control": "private, max-age=60",
  "Content-Length": String(payload.length),
}, method === "HEAD" ? undefined : payload);
