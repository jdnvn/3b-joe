// If invalid, returns 400 error response directly.
// If valid, produces no stdout → this output step never responds.

const input = await Bun.stdin.text();

// Parse HTTP request - handle both \r\n and \n line endings
const separator = input.includes("\r\n\r\n") ? "\r\n\r\n" : "\n\n";
const lineEnd = input.includes("\r\n") ? "\r\n" : "\n";
const bodyStart = input.indexOf(separator);
const rawBody = bodyStart >= 0 ? input.slice(bodyStart + separator.length) : input;
const firstLine = input.split(lineEnd)[0] || "";
const method = firstLine.split(" ")[0];

const errors: string[] = [];

if (method !== "POST") {
  errors.push("Method must be POST");
}

try {
  const data = JSON.parse(rawBody);
  if (!data.name || typeof data.name !== "string" || data.name.trim() === "") {
    errors.push("name is required");
  }
  if (!data.email || typeof data.email !== "string" || !data.email.includes("@")) {
    errors.push("email must be a valid email address");
  }
} catch {
  errors.push("Request body must be valid JSON");
}

if (errors.length > 0) {
  console.error(`Validation failed: ${errors.join(", ")}`);
  const response = {
    success: false,
    message: "Validation failed",
    errors,
  };
  const body = JSON.stringify(response, null, 2);
  process.stdout.write(
    `HTTP/1.1 400 Bad Request\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`
  );
} else {
  // Valid — produce NO output so this output step doesn't respond
  console.error("Validation passed, deferring to Handle Request");
}
