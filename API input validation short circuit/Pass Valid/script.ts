// Filter: passes data through ONLY if input is valid.
// If invalid, produces no stdout → downstream "Handle Request" never runs.

const input = await Bun.stdin.text();

// Parse HTTP request - handle both \r\n and \n line endings
const separator = input.includes("\r\n\r\n") ? "\r\n\r\n" : "\n\n";
const lineEnd = input.includes("\r\n") ? "\r\n" : "\n";
const bodyStart = input.indexOf(separator);
const rawBody = bodyStart >= 0 ? input.slice(bodyStart + separator.length) : input;
const firstLine = input.split(lineEnd)[0] || "";
const method = firstLine.split(" ")[0];

console.error(`Method: ${method}`);
console.error(`Body: ${rawBody}`);

const errors: string[] = [];

if (method !== "POST") {
  errors.push("Method must be POST");
}

let data: any = null;
try {
  data = JSON.parse(rawBody);

  if (!data.name || typeof data.name !== "string" || data.name.trim() === "") {
    errors.push("name is required");
  }
  if (!data.email || typeof data.email !== "string" || !data.email.includes("@")) {
    errors.push("email must be a valid email address");
  }
} catch {
  errors.push("Request body must be valid JSON");
}

if (errors.length === 0) {
  console.error("Validation passed, forwarding to Handle Request");
  console.log(rawBody);
} else {
  console.error(`Validation failed (${errors.join(", ")}), short-circuiting`);
}
