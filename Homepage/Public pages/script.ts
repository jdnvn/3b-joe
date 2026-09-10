const SPACE_ID = "0a5HqwABsn1s";

type Link = Record<string, unknown>;

const res = await fetch(
  `${process.env.THREE_B_API_URL}/api/v1/links?space_id=${SPACE_ID}&type=webpage`,
);

if (!res.ok) {
  console.error(`3B API returned ${res.status}: ${(await res.text()).slice(0, 500)}`);
  process.exit(1);
}

const links = (await res.json()) as Link[];

const seen = new Set<string>();

const pages = links
  .map((l) => ({
    title: String(l.title ?? l.step_dir ?? "Untitled"),
    url: String(l.url ?? ""),
    workflow: String(l.workflow_name ?? ""),
  }))
  .filter((p) => {
    if (!p.url || p.url.replace(/\/$/, "") === "https://joe.original.3b.run") return false;
    if (seen.has(p.url)) return false;
    seen.add(p.url);
    return true;
  })
  .sort((a, b) => a.workflow.localeCompare(b.workflow) || a.title.localeCompare(b.title));

const body = JSON.stringify({ pages });

process.stdout.write(
  [
    "HTTP/1.1 200 OK",
    "Content-Type: application/json",
    `Content-Length: ${Buffer.byteLength(body)}`,
    "Cache-Control: no-store",
    "",
    body,
  ].join("\r\n"),
);
