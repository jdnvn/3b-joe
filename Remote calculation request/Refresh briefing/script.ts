const body = JSON.stringify({ queued: true });

process.stdout.write(
  [
    "HTTP/1.1 202 Accepted",
    "Content-Type: application/json",
    `Content-Length: ${Buffer.byteLength(body)}`,
    "",
    body,
  ].join("\r\n"),
);
