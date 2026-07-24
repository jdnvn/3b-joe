// Read the HTTP request from stdin
const raw = await Bun.stdin.text();

// Parse form body from the HTTP request
const bodyStart = raw.indexOf("\r\n\r\n");
const body = bodyStart !== -1 ? raw.slice(bodyStart + 4) : raw;

// Parse URL-encoded form data
const params = new URLSearchParams(body);
const spaceId = params.get("space_id");
const prompt = params.get("prompt");
const name = params.get("name") || undefined;

if (!spaceId || !prompt) {
  console.error("Missing required fields: space_id and prompt");
  process.exit(1);
}

console.error(`Creating workflow in space ${spaceId} with prompt: ${prompt.slice(0, 80)}...`);

// Call the 3B API to create the workflow
const payload: Record<string, string> = {
  space_id: spaceId,
  prompt: prompt,
};
if (name) {
  payload.name = name;
}

const response = await fetch("https://api.original.3b.dev/api/v1/workflows", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
});

if (!response.ok) {
  const errorBody = await response.text();
  console.error(`API error ${response.status}: ${errorBody}`);
  // Still output the error so the result page can display it
  console.log(JSON.stringify({
    error: true,
    status: response.status,
    message: errorBody,
  }));
  process.exit(0);
}

const result = await response.json();
console.error(`Workflow created: ${result.id}`);
console.log(JSON.stringify({
  error: false,
  ...result,
  space_id: spaceId,
  prompt: prompt,
  name: name || null,
}));
