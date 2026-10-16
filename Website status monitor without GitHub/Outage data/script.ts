const path = "/storage/github_outages/outages.json";
const file = Bun.file(path);

function respond(status: string, body: string) {
  process.stdout.write(
    [
      `HTTP/1.1 ${status}`,
      "Content-Type: application/json",
      "Cache-Control: public, max-age=300",
      `Content-Length: ${Buffer.byteLength(body)}`,
      "",
      body,
    ].join("\r\n"),
  );
}

if (!(await file.exists())) {
  respond("503 Service Unavailable", JSON.stringify({ error: "outage cache not built yet" }));
} else {
  respond("200 OK", await file.text());
}
