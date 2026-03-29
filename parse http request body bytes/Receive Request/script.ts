const raw = await Bun.stdin.text();

// RFC 7230: headers and body are separated by \r\n\r\n
const separatorIndex = raw.indexOf("\r\n\r\n");

if (separatorIndex === -1) {
  // No body found — output empty string so downstream still runs
  console.error("No body separator found in request");
  process.stdout.write("");
} else {
  const body = raw.slice(separatorIndex + 4);
  console.error(`Parsed body (${body.length} bytes)`);
  process.stdout.write(body);
}
