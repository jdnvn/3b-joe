const raw = await Bun.stdin.text();

// RFC 7230: headers and body are separated by \r\n\r\n
const separatorIndex = raw.indexOf("\r\n\r\n");

const body = separatorIndex === -1 ? "" : raw.slice(separatorIndex + 4);
console.error(`Echoing body (${body.length} bytes)`);

process.stdout.write(
  `HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`
);
