const STORE = "/storage/briefing/latest.json";

const file = Bun.file(STORE);
const body = (await file.exists())
  ? await file.text()
  : JSON.stringify({ empty: true, message: "No briefing built yet." });

process.stdout.write(
  [
    "HTTP/1.1 200 OK",
    "Content-Type: application/json",
    "Cache-Control: no-store",
    `Content-Length: ${Buffer.byteLength(body)}`,
    "",
    body,
  ].join("\r\n"),
);
