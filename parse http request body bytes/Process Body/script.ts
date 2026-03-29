// Receives the raw body bytes from the upstream request
const body = await Bun.stdin.text();
console.error(`Received body (${body.length} bytes)`);
console.log(body);
