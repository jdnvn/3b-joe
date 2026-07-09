import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";

// ---------- storage ----------
const ROOT = "/storage/clm";
const FILES = `${ROOT}/files`;
mkdirSync(FILES, { recursive: true });
const db = new Database(`${ROOT}/clm.db`);
db.exec("PRAGMA journal_mode = WAL;");
db.exec(`
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, title TEXT, doc_type TEXT, parties TEXT, source TEXT,
  status TEXT, content TEXT, orig_filename TEXT, orig_path TEXT, docx_path TEXT,
  created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS versions (
  id TEXT PRIMARY KEY, document_id TEXT, version INTEGER, content TEXT, note TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, title TEXT, transcript TEXT, created_at TEXT, updated_at TEXT
);
`);

const nowIso = () => new Date().toISOString();
const newId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const BRANCH = process.env._3B_BRANCH_ID || "";
const branchQ = BRANCH ? `&branch=${encodeURIComponent(BRANCH)}` : "";

// ---------- tools ----------
function docRow(r: any) {
  return {
    id: r.id, title: r.title, doc_type: r.doc_type,
    parties: JSON.parse(r.parties || "[]"), source: r.source, status: r.status,
    orig_filename: r.orig_filename, has_docx: !!r.docx_path,
    created_at: r.created_at, updated_at: r.updated_at,
  };
}

const tools = [
  {
    name: "list_documents",
    description: "List all stored documents (drafted and uploaded) with their metadata. Use this to find a document's id before reading, editing, or exporting it.",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "get_document",
    description: "Fetch the full current text/markdown of a stored document by id, so you can read it back, summarize it, or analyze the other party's language.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "save_document",
    description: "Persist a NEW document you have drafted. Provide the complete document text as markdown. Returns the new document id.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        doc_type: { type: "string", description: "e.g. 'Mutual NDA', 'MSA', 'Demand Letter', 'Coverage Analysis'" },
        parties: { type: "array", items: { type: "string" } },
        content_markdown: { type: "string", description: "The full document body in markdown. Use # for the title, ## for section headings, numbered or bulleted lists for clauses." },
        status: { type: "string", enum: ["draft", "final"], description: "Defaults to draft." },
      },
      required: ["title", "content_markdown"],
    },
  },
  {
    name: "update_document",
    description: "Save a revised version of an existing document. Stores a version snapshot and replaces the current text.",
    input_schema: {
      type: "object",
      properties: { id: { type: "string" }, content_markdown: { type: "string" }, note: { type: "string", description: "Short description of what changed." } },
      required: ["id", "content_markdown"],
    },
  },
  {
    name: "build_docx",
    description: "Render a stored document to a downloadable Microsoft Word (.docx) file. Returns a download link to share with the user.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
];

async function runTool(name: string, input: any): Promise<any> {
  if (name === "list_documents") {
    const rows = db.query("SELECT * FROM documents ORDER BY updated_at DESC").all() as any[];
    return { documents: rows.map(docRow) };
  }
  if (name === "get_document") {
    const r = db.query("SELECT * FROM documents WHERE id = ?").get(input.id) as any;
    if (!r) return { error: "not found" };
    return { document: { ...docRow(r), content: r.content } };
  }
  if (name === "save_document") {
    const id = newId("doc");
    const ts = nowIso();
    db.query(
      `INSERT INTO documents (id,title,doc_type,parties,source,status,content,orig_filename,orig_path,docx_path,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(id, input.title, input.doc_type || "Agreement", JSON.stringify(input.parties || []),
      "drafted", input.status || "draft", input.content_markdown, null, null, null, ts, ts);
    db.query(`INSERT INTO versions (id,document_id,version,content,note,created_at) VALUES (?,?,?,?,?,?)`)
      .run(newId("ver"), id, 1, input.content_markdown, "initial draft", ts);
    return { id, status: input.status || "draft", message: "Saved." };
  }
  if (name === "update_document") {
    const r = db.query("SELECT * FROM documents WHERE id = ?").get(input.id) as any;
    if (!r) return { error: "not found" };
    const ts = nowIso();
    const ver = (db.query("SELECT COALESCE(MAX(version),0)+1 AS v FROM versions WHERE document_id = ?").get(input.id) as any).v;
    db.query("UPDATE documents SET content = ?, docx_path = NULL, updated_at = ? WHERE id = ?").run(input.content_markdown, ts, input.id);
    db.query(`INSERT INTO versions (id,document_id,version,content,note,created_at) VALUES (?,?,?,?,?,?)`)
      .run(newId("ver"), input.id, ver, input.content_markdown, input.note || "revision", ts);
    return { id: input.id, version: ver, message: "Updated." };
  }
  if (name === "build_docx") {
    const r = db.query("SELECT id, title FROM documents WHERE id = ?").get(input.id) as any;
    if (!r) return { error: "not found" };
    return { id: r.id, download_url: `/clm-download?id=${r.id}${branchQ}`, message: "DOCX ready for download." };
  }
  return { error: "unknown tool" };
}

// ---------- Claude loop ----------
const SYSTEM = `You are the orchestrator of an AI-native Contract Lifecycle Management (CLM) system for legal professionals — in-house counsel, insurance attorneys, solo practitioners, paralegals, and anyone working with agreements.

You can draft, store, revise, read back, summarize, and risk-analyze legal documents, and export them to Word. You have tools to persist and retrieve documents.

Behavior:
- When asked to draft an agreement (NDA, MSA, services agreement, demand letter, coverage position, employment letter, anything), WRITE the complete document yourself in clean markdown — use "# Title", "## SECTION HEADINGS", and numbered clauses. Fill in the specific parties, dates, jurisdictions, and terms the user gave you; for anything they did NOT specify, insert a clearly bracketed placeholder like [EFFECTIVE DATE] rather than inventing facts. Then call save_document with the full text.
- To revise an existing document, get_document first, then update_document with the full revised text.
- When asked to "read it back", retrieve it and present a faithful summary or the key clauses.
- For review/risk analysis of a counterparty's draft, get_document, then point out unusual, one-sided, missing, or risky language clause by clause, and suggest specific edits. Be concrete.
- When the user wants a file, call build_docx and give them the download link.
- Be precise and practical. Keep chat replies focused; the full text lives in the stored document.
- Always include a brief reminder that you assist legal work but do not replace independent legal judgment, when giving substantive drafting or analysis.

Use markdown in your chat replies. Reference document ids when relevant.`;

type Block = any;
type Msg = { role: "user" | "assistant"; content: Block[] | string };

async function callClaude(messages: Msg[]) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 8000,
      stream: true,
      // Cache the (large) system prompt + tool definitions across the multi-turn loop.
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools,
      messages,
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Claude API ${res.status}: ${t}`);
  }
  // Assemble the streamed SSE events into a normal message object.
  const content: Block[] = [];
  let stop_reason = "";
  let buf = "";
  const decoder = new TextDecoder();
  for await (const chunk of res.body as any) {
    buf += decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let ev: any;
      try { ev = JSON.parse(data); } catch { continue; }
      if (ev.type === "content_block_start") {
        const b = { ...ev.content_block };
        if (b.type === "tool_use") b._json = "";
        content[ev.index] = b;
      } else if (ev.type === "content_block_delta") {
        const b = content[ev.index];
        if (!b) continue;
        if (ev.delta.type === "text_delta") b.text = (b.text || "") + ev.delta.text;
        else if (ev.delta.type === "input_json_delta") b._json = (b._json || "") + ev.delta.partial_json;
      } else if (ev.type === "message_delta") {
        if (ev.delta?.stop_reason) stop_reason = ev.delta.stop_reason;
      } else if (ev.type === "error") {
        throw new Error(`Claude stream error: ${JSON.stringify(ev.error)}`);
      }
    }
  }
  for (const b of content) {
    if (b && b.type === "tool_use") {
      try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = {}; }
      delete b._json;
    }
  }
  return { content: content.filter(Boolean), stop_reason };
}

function parseRequest(raw: string) {
  const sep = raw.indexOf("\r\n\r\n");
  const head = sep === -1 ? raw : raw.slice(0, sep);
  const body = sep === -1 ? "" : raw.slice(sep + 4);
  const method = head.split("\r\n")[0].split(" ")[0].toUpperCase();
  return { method, body };
}
function respond(status: number, obj: unknown) {
  const body = JSON.stringify(obj);
  process.stdout.write(
    [
      `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}`,
      "Content-Type: application/json; charset=utf-8",
      `Content-Length: ${Buffer.byteLength(body)}`,
      "Access-Control-Allow-Origin: *",
      "",
      body,
    ].join("\r\n"),
  );
}

async function main() {
const raw = await Bun.stdin.text();
const req = parseRequest(raw);

try {
  const payload = JSON.parse(req.body || "{}");
  const userMessage: string = (payload.message || "").trim();
  let convId: string = payload.conversationId || "";

  let messages: Msg[] = [];
  let convRow: any = null;
  if (convId) {
    convRow = db.query("SELECT * FROM conversations WHERE id = ?").get(convId) as any;
    if (convRow?.transcript) messages = JSON.parse(convRow.transcript);
  }
  if (!convId || !convRow) {
    convId = newId("conv");
    const ts = nowIso();
    db.query("INSERT INTO conversations (id,title,transcript,created_at,updated_at) VALUES (?,?,?,?,?)")
      .run(convId, userMessage.slice(0, 60) || "New conversation", "[]", ts, ts);
  }

  if (!userMessage) { respond(400, { error: "message required" }); return; }
  messages.push({ role: "user", content: userMessage });

  const toolsUsed: string[] = [];
  let finalText = "";
  for (let i = 0; i < 12; i++) {
    const resp = await callClaude(messages);
    messages.push({ role: "assistant", content: resp.content });
    const toolUses = (resp.content as Block[]).filter((b) => b.type === "tool_use");
    if (resp.stop_reason === "tool_use" && toolUses.length) {
      const results: Block[] = [];
      for (const tu of toolUses) {
        toolsUsed.push(tu.name);
        let out: any;
        try {
          out = await runTool(tu.name, tu.input || {});
        } catch (e) {
          out = { error: (e as Error).message };
        }
        results.push({ type: "tool_result", tool_use_id: tu.id, content: JSON.stringify(out) });
      }
      messages.push({ role: "user", content: results });
      continue;
    }
    finalText = (resp.content as Block[]).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
    break;
  }

  db.query("UPDATE conversations SET transcript = ?, updated_at = ? WHERE id = ?")
    .run(JSON.stringify(messages), nowIso(), convId);

  const docs = (db.query("SELECT * FROM documents ORDER BY updated_at DESC").all() as any[]).map(docRow);
  respond(200, { conversationId: convId, reply: finalText || "(no reply)", toolsUsed, documents: docs });
} catch (e) {
  console.error(e);
  respond(500, { error: (e as Error).message });
}
}
await main();
