// Read raw PNG bytes from stdin
const chunks: Buffer[] = [];
for await (const chunk of Bun.stdin.stream()) {
  chunks.push(Buffer.from(chunk));
}
const imageBuffer = Buffer.concat(chunks);

const headers = [
  "HTTP/1.1 200 OK",
  "Content-Type: image/png",
  `Content-Length: ${imageBuffer.length}`,
  "",
  "",
].join("\r\n");

process.stdout.write(headers);
process.stdout.write(imageBuffer);
