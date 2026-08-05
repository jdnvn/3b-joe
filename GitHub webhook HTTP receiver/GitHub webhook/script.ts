const input = await Bun.stdin.text();

// Parse the HTTP request
const lines = input.split("\r\n");
const requestLine = lines[0];
const [method, path] = requestLine.split(" ");

// Extract headers
const headers: Record<string, string> = {};
let i = 1;
while (i < lines.length && lines[i] !== "") {
  const [key, ...rest] = lines[i].split(": ");
  headers[key.toLowerCase()] = rest.join(": ");
  i++;
}

// Extract body
const body = lines.slice(i + 1).join("\r\n");

// Parse the GitHub event
const event = headers["x-github-event"] || "unknown";
let payload: any = {};
try {
  payload = JSON.parse(body);
} catch {
  payload = { raw: body };
}

const output = {
  event,
  action: payload.action || null,
  repository: payload.repository?.full_name || null,
  sender: payload.sender?.login || null,
  payload,
};

console.log(JSON.stringify(output, null, 2));
