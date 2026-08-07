const raw = await Bun.stdin.text();
const requestLine = raw.slice(0, raw.indexOf("\r\n"));
const [, target = "/"] = requestLine.split(" ");
const url = new URL(target, "http://store.local");

function fail(status: string, message: string): never {
  process.stdout.write(
    [
      `HTTP/1.1 ${status}`,
      "Content-Type: text/plain; charset=utf-8",
      `Content-Length: ${Buffer.byteLength(message)}`,
      "",
      message,
    ].join("\r\n"),
  );
  process.exit(0);
}

const design = url.searchParams.get("design") ?? "";
if (!/^[a-z0-9-]{1,64}$/.test(design)) fail("400 Bad Request", "design must be a slug");

const file = Bun.file(`/storage/printfiles/${design}.png`);
if (!(await file.exists())) fail("404 Not Found", "No such design");

process.stdout.write(
  [
    "HTTP/1.1 200 OK",
    "Content-Type: image/png",
    `Content-Length: ${file.size}`,
    "Cache-Control: public, max-age=3600",
    `Content-Disposition: inline; filename="${design}.png"`,
    "",
    "",
  ].join("\r\n"),
);

for await (const chunk of file.stream()) process.stdout.write(chunk);
