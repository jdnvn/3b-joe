import { readdirSync, readFileSync, existsSync } from "node:fs";

const DIR = "/storage/mockups";

const manifest = existsSync(`${DIR}/manifest.json`)
  ? (JSON.parse(readFileSync(`${DIR}/manifest.json`, "utf8")) as {
      images: { id: string; design: string; garment: string; subject: string }[];
    })
  : { images: [] };

const files = existsSync(DIR) ? new Set(readdirSync(DIR)) : new Set<string>();
const known = new Set(manifest.images.map((image) => `${image.id}.jpg`));
const orphans = [...files].filter((name) => name.endsWith(".jpg") && !known.has(name)).sort();

const tile = (id: string, caption: string) => {
  const data = readFileSync(`${DIR}/${id}.jpg`).toString("base64");
  return `<figure>
      <img src="data:image/jpeg;base64,${data}" alt="${id}" loading="lazy">
      <figcaption><strong>${id}</strong><br>${caption}</figcaption>
    </figure>`;
};

const tiles = [
  ...manifest.images
    .filter((image) => files.has(`${image.id}.jpg`))
    .map((image) => tile(image.id, image.subject ?? "")),
  ...orphans.map((name) => tile(name.replace(/\.jpg$/, ""), "not in manifest")),
];

const body =
  tiles.length > 0
    ? `<div class="grid">${tiles.join("")}</div>`
    : `<p class="empty">No mockups yet. Run the <strong>Model mockups</strong> step.</p>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mockup contact sheet · Monospace Supply Co.</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: 40px; background: #f6f4f1; color: #1b1613;
         font: 14px/1.5 ui-sans-serif, system-ui, -apple-system, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 20px; font-weight: 600; }
  p.meta { margin: 0 0 32px; color: #7a716a; font: 12px ui-monospace, monospace; }
  .grid { display: grid; gap: 28px; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  figure { margin: 0; }
  img { width: 100%; aspect-ratio: 4 / 5; object-fit: cover; border-radius: 6px;
        background: #e7e2dc; display: block; }
  figcaption { margin-top: 8px; color: #7a716a; font: 11px/1.45 ui-monospace, monospace; }
  figcaption strong { color: #1b1613; font-weight: 600; }
  .empty { color: #7a716a; }
</style>
</head>
<body>
<h1>Mockup contact sheet</h1>
<p class="meta">${tiles.length} image${tiles.length === 1 ? "" : "s"} on the mockups volume</p>
${body}
</body>
</html>`;

const payload = Buffer.from(html);
process.stdout.write(
  [
    "HTTP/1.1 200 OK",
    "Content-Type: text/html; charset=utf-8",
    `Content-Length: ${payload.length}`,
    "Cache-Control: no-store",
    "",
    "",
  ].join("\r\n"),
);
process.stdout.write(payload);
