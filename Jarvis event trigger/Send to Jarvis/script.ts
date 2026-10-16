const ENDPOINT = "http://assistant.joe.internal:7861/event";

const raw = (await Bun.stdin.text()).trim();
if (!raw) {
  console.error("no input received");
  process.exit(1);
}

let event: unknown;
try {
  event = JSON.parse(raw);
} catch {
  console.error("input is not valid JSON");
  process.exit(1);
}

const res = await fetch(ENDPOINT, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(event),
});

const body = await res.text();

if (!res.ok) {
  console.error(`jarvis returned ${res.status}: ${body.slice(0, 1000)}`);
  process.exit(1);
}

console.log(JSON.stringify({ status: res.status, response: body }));
