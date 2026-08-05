const body = Buffer.from(await Bun.stdin.arrayBuffer());

const headers = [
  "HTTP/1.1 200 OK",
  "Content-Type: application/octet-stream",
  `Content-Length: ${body.length}`,
  "",
  "",
].join("\r\n");

process.stdout.write(headers);
process.stdout.write(body);
