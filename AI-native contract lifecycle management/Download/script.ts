import { Database } from "bun:sqlite";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from "docx";

const ROOT = "/storage/clm";
const db = new Database(`${ROOT}/clm.db`);

function parseRequest(raw: string) {
  const head = raw.split("\r\n\r\n")[0];
  const target = head.split("\r\n")[0].split(" ")[1] || "/";
  return new URL(target, "http://x").searchParams;
}
function notFound(msg: string) {
  process.stdout.write(
    ["HTTP/1.1 404 Not Found", "Content-Type: text/plain; charset=utf-8", `Content-Length: ${Buffer.byteLength(msg)}`, "", msg].join("\r\n"),
  );
}

function inlineRuns(text: string, bold = false): TextRun[] {
  const runs: TextRun[] = [];
  for (const p of text.split(/(\*\*[^*]+\*\*)/g)) {
    if (!p) continue;
    if (p.startsWith("**") && p.endsWith("**")) runs.push(new TextRun({ text: p.slice(2, -2), bold: true }));
    else runs.push(new TextRun({ text: p, bold }));
  }
  return runs.length ? runs : [new TextRun({ text, bold })];
}
function markdownToDocx(md: string, title: string): Document {
  const children: Paragraph[] = [];
  for (const raw of md.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) { children.push(new Paragraph({ children: [] })); continue; }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^#\s+(.*)/))) children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, children: inlineRuns(m[1], true) }));
    else if ((m = line.match(/^##\s+(.*)/))) children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: inlineRuns(m[1], true) }));
    else if ((m = line.match(/^###\s+(.*)/))) children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: inlineRuns(m[1], true) }));
    else if ((m = line.match(/^\s*[-*]\s+(.*)/))) children.push(new Paragraph({ bullet: { level: 0 }, children: inlineRuns(m[1]) }));
    else if ((m = line.match(/^\s*(\d+)\.\s+(.*)/))) children.push(new Paragraph({ numbering: { reference: "num", level: 0 }, children: inlineRuns(m[2]) }));
    else children.push(new Paragraph({ children: inlineRuns(line) }));
  }
  return new Document({
    creator: "AI CLM",
    title,
    numbering: { config: [{ reference: "num", levels: [{ level: 0, format: "decimal", text: "%1.", alignment: AlignmentType.START }] }] },
    sections: [{ children }],
  });
}

const raw = await Bun.stdin.text();
const q = parseRequest(raw);
const id = q.get("id");
const row = id ? (db.query("SELECT id, title, content, source FROM documents WHERE id = ?").get(id) as any) : null;

if (!row) {
  notFound("Document not found.");
} else {
  const md = row.source === "uploaded" && !String(row.content || "").startsWith("#")
    ? `# ${row.title}\n\n${row.content}`
    : row.content || `# ${row.title}`;
  const buf = await Packer.toBuffer(markdownToDocx(md, row.title));
  const safe = String(row.title).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60) || "document";
  process.stdout.write(
    [
      "HTTP/1.1 200 OK",
      "Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      `Content-Disposition: attachment; filename=\"${safe}.docx\"`,
      `Content-Length: ${buf.length}`,
      "",
      "",
    ].join("\r\n"),
  );
  process.stdout.write(buf);
}
