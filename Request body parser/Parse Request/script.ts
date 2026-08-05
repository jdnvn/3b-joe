const raw = Buffer.from(await Bun.stdin.arrayBuffer());

// Find the blank line separating headers from body (CRLFCRLF)
const separator = Buffer.from("\r\n\r\n");
const sepIndex = raw.indexOf(separator);

if (sepIndex === -1) {
  // No headers found — treat entire input as body
  process.stdout.write(raw);
} else {
  const body = raw.subarray(sepIndex + separator.length);
  process.stdout.write(body);
}
