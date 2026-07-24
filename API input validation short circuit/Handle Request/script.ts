// Output step: returns 200 success response.
// Only runs when Pass Valid produces output (valid input).

const input = await Bun.stdin.text();
const data = JSON.parse(input);

console.error("Processing valid request:", JSON.stringify(data));

// Simulate some API work
const response = {
  success: true,
  message: `User ${data.name} (${data.email}) created successfully`,
  id: crypto.randomUUID(),
  timestamp: new Date().toISOString(),
};

const body = JSON.stringify(response, null, 2);

process.stdout.write(
  `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`
);
