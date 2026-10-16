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

const pages = links
  .map((l) => ({
    title: String(l.title ?? l.name ?? l.step ?? "Untitled"),
    url: String(l.url ?? ""),
    workflow: String(l.workflow_name ?? l.workflowName ?? ""),
  }))
  .filter((p) => p.url)
  .sort((a, b) => a.title.localeCompare(b.title));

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
