import { useEffect, useRef, useState } from "react";

const BRANCH = new URLSearchParams(location.search).get("branch") || "";
const q = (path: string) => path + (BRANCH ? (path.includes("?") ? "&" : "?") + "branch=" + encodeURIComponent(BRANCH) : "");

type Doc = {
  id: string; title: string; doc_type: string; parties: string[];
  source: string; status: string; orig_filename: string | null; updated_at: string;
};
type Msg = { role: "user" | "assistant"; text: string };

const SUGGESTIONS = [
  "Draft a mutual NDA between [Party A] and [Party B], Delaware law, 2-year term.",
  "Read back the key clauses of my most recent agreement.",
  "Review the document I just uploaded — what's one-sided or risky?",
  "Draft a demand letter for unpaid invoices totaling $42,000.",
];

// ---------- tiny markdown renderer ----------
function inline(text: string, key: string) {
  const nodes: any[] = [];
  // links [t](u) and bold **t**
  const re = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    if (m[1]) {
      const href = q(m[2].split("&branch=")[0]);
      nodes.push(
        <a key={key + i} href={href} className="text-[#7c2d2d] underline decoration-[#c9a96a] underline-offset-2 font-medium hover:text-[#5a1f1f]">{m[1]}</a>,
      );
    } else if (m[3]) {
      nodes.push(<strong key={key + i} className="font-semibold text-[#26221c]">{m[3]}</strong>);
    } else if (m[4]) {
      nodes.push(<code key={key + i} className="font-mono text-[0.82em] bg-[#e9e2d3] px-1.5 py-0.5 rounded text-[#5a4a2f]">{m[4]}</code>);
    }
    last = m.index + m[0].length; i++;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: any[] = [];
  let i = 0, k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (line.startsWith("|") && lines[i + 1]?.includes("---")) {
      const rows: string[][] = [];
      let j = i;
      while (j < lines.length && lines[j].startsWith("|")) {
        rows.push(lines[j].split("|").slice(1, -1).map((c) => c.trim())); j++;
      }
      const head = rows[0]; const body = rows.slice(2);
      blocks.push(
        <table key={k++} className="w-full text-sm my-3 border-collapse">
          <thead><tr>{head.map((h, x) => <th key={x} className="text-left font-semibold text-[#5a4a2f] border-b border-[#d8cdb5] pb-1.5 pr-3">{inline(h, k + "h" + x)}</th>)}</tr></thead>
          <tbody>{body.map((r, y) => <tr key={y} className="border-b border-[#e4dcc9]">{r.map((c, x) => <td key={x} className="py-1.5 pr-3 align-top text-[#3a342b]">{inline(c, k + "r" + y + x)}</td>)}</tr>)}</tbody>
        </table>,
      );
      i = j; continue;
    }
    let m;
    if ((m = line.match(/^###\s+(.*)/))) { blocks.push(<h3 key={k++} className="font-['Fraunces',serif] text-lg font-600 text-[#26221c] mt-4 mb-1">{inline(m[1], k + "")}</h3>); i++; continue; }
    if ((m = line.match(/^##\s+(.*)/))) { blocks.push(<h2 key={k++} className="font-['Fraunces',serif] text-xl font-600 text-[#1c1812] mt-4 mb-1.5">{inline(m[1], k + "")}</h2>); i++; continue; }
    if ((m = line.match(/^#\s+(.*)/))) { blocks.push(<h1 key={k++} className="font-['Fraunces',serif] text-2xl font-700 text-[#1c1812] mt-2 mb-2">{inline(m[1], k + "")}</h1>); i++; continue; }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^[-*]\s+/, "")); i++; }
      blocks.push(<ul key={k++} className="list-disc pl-5 my-2 space-y-1 text-[#3a342b]">{items.map((it, x) => <li key={x}>{inline(it, k + "li" + x)}</li>)}</ul>);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) { items.push(lines[i].replace(/^\d+\.\s+/, "")); i++; }
      blocks.push(<ol key={k++} className="list-decimal pl-5 my-2 space-y-1 text-[#3a342b]">{items.map((it, x) => <li key={x}>{inline(it, k + "ol" + x)}</li>)}</ol>);
      continue;
    }
    if (/^>\s?/.test(line)) { blocks.push(<blockquote key={k++} className="border-l-2 border-[#c9a96a] pl-3 my-2 text-[#6b5d45] italic text-sm">{inline(line.replace(/^>\s?/, ""), k + "")}</blockquote>); i++; continue; }
    if (/^---+$/.test(line.trim())) { blocks.push(<hr key={k++} className="my-3 border-[#e0d6c0]" />); i++; continue; }
    blocks.push(<p key={k++} className="my-1.5 leading-relaxed text-[#3a342b]">{inline(line, k + "")}</p>);
    i++;
  }
  return <div>{blocks}</div>;
}

const statusStyle: Record<string, string> = {
  draft: "bg-[#e8e1cf] text-[#7a6a45]",
  final: "bg-[#dbe6da] text-[#3f6b46]",
  received: "bg-[#efddd6] text-[#9c5034]",
};

export default function App() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [convId, setConvId] = useState("");
  const [docs, setDocs] = useState<Doc[]>([]);
  const [uploading, setUploading] = useState(false);
  const [viewer, setViewer] = useState<{ title: string; content: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function loadDocs() {
    try {
      const r = await fetch(q("/clm-docs?action=list"));
      const j = await r.json();
      setDocs(j.documents || []);
    } catch {}
  }
  useEffect(() => { loadDocs(); }, []);
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }); }, [messages, loading]);

  async function send(text: string) {
    if (!text.trim() || loading) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", text }]);
    setLoading(true);
    try {
      const r = await fetch(q("/clm-agent"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId: convId || undefined }),
      });
      const j = await r.json();
      if (j.error) {
        setMessages((m) => [...m, { role: "assistant", text: "⚠️ " + j.error }]);
      } else {
        setConvId(j.conversationId);
        setMessages((m) => [...m, { role: "assistant", text: j.reply }]);
        if (j.documents) setDocs(j.documents);
      }
    } catch (e: any) {
      setMessages((m) => [...m, { role: "assistant", text: "⚠️ Network error: " + e.message }]);
    } finally {
      setLoading(false);
    }
  }

  async function onUpload(file: File) {
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      let bin = "";
      const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const b64 = btoa(bin);
      await fetch(q("/clm-docs?action=upload"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, title: file.name, contentBase64: b64 }),
      });
      await loadDocs();
      setMessages((m) => [...m, { role: "assistant", text: `📎 Uploaded **${file.name}**. Ask me to read it back or review it for risky language.` }]);
    } catch (e: any) {
      setMessages((m) => [...m, { role: "assistant", text: "⚠️ Upload failed: " + e.message }]);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function openDoc(id: string) {
    const r = await fetch(q("/clm-docs?action=get&id=" + id));
    const j = await r.json();
    if (j.document) setViewer({ title: j.document.title, content: j.document.content });
  }

  return (
    <div className="min-h-screen bg-[#f3efe6] text-[#26221c] font-['Spline_Sans',sans-serif] flex flex-col"
      style={{ backgroundImage: "radial-gradient(circle at 12% 0%, rgba(201,169,106,0.10), transparent 45%), radial-gradient(circle at 100% 100%, rgba(124,45,45,0.06), transparent 40%)" }}>

      {/* header */}
      <header className="border-b border-[#ddd2bb] px-6 sm:px-10 py-4 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-baseline gap-3">
          <div className="font-['Fraunces',serif] text-2xl font-700 tracking-tight text-[#1c1812]">Counsel<span className="text-[#7c2d2d]">.</span></div>
          <span className="hidden sm:inline text-[11px] uppercase tracking-[0.22em] text-[#8a7c5f] font-mono">AI Contract Lifecycle</span>
        </div>
        <div className="text-xs text-[#8a7c5f] font-mono">{docs.length} document{docs.length === 1 ? "" : "s"} on file</div>
      </header>

      <div className="flex-1 grid lg:grid-cols-[1.55fr_1fr] gap-0 min-h-0">
        {/* chat */}
        <section className="flex flex-col min-h-0 border-r border-[#ddd2bb]">
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 sm:px-9 py-7">
            {messages.length === 0 ? (
              <div className="max-w-xl mx-auto mt-6">
                <h1 className="font-['Fraunces',serif] text-[2.1rem] leading-tight font-600 text-[#1c1812]">Your legal desk, on call.</h1>
                <p className="mt-3 text-[#5d5444] leading-relaxed">
                  Draft, store, read back, and stress-test agreements. Upload a counterparty's draft and ask what stands out — or have a clean document built and exported to Word.
                </p>
                <div className="mt-7 space-y-2.5">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)}
                      className="block w-full text-left px-4 py-3 rounded-lg border border-[#ddd2bb] bg-[#faf7f0] hover:border-[#c9a96a] hover:bg-[#f6f0e2] transition text-sm text-[#433c2e]">
                      {s}
                    </button>
                  ))}
                </div>
                <p className="mt-6 text-[11px] text-[#9a8d70] font-mono">Assists legal work — not a substitute for independent legal judgment.</p>
              </div>
            ) : (
              <div className="max-w-2xl mx-auto space-y-5">
                {messages.map((m, i) => (
                  <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                    {m.role === "user" ? (
                      <div className="bg-[#26221c] text-[#f3efe6] rounded-2xl rounded-br-sm px-4 py-2.5 max-w-[85%] text-sm leading-relaxed whitespace-pre-wrap">{m.text}</div>
                    ) : (
                      <div className="max-w-full">
                        <div className="text-[10px] uppercase tracking-[0.2em] text-[#a08a5a] font-mono mb-1.5">Counsel</div>
                        <div className="text-[15px]"><Markdown text={m.text} /></div>
                      </div>
                    )}
                  </div>
                ))}
                {loading && (
                  <div className="flex items-center gap-2 text-[#8a7c5f] text-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7c2d2d] animate-pulse" />
                    <span className="font-mono text-xs">drafting…</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* composer */}
          <div className="border-t border-[#ddd2bb] px-5 sm:px-9 py-4 bg-[#f6f2e9]">
            <div className="max-w-2xl mx-auto flex items-end gap-2">
              <button onClick={() => fileRef.current?.click()} disabled={uploading}
                className="shrink-0 h-11 w-11 rounded-lg border border-[#d3c8b0] bg-[#faf7f0] hover:border-[#c9a96a] flex items-center justify-center text-[#7c2d2d] disabled:opacity-50"
                title="Upload a document">
                {uploading ? <span className="text-xs font-mono">…</span> : <span className="text-xl leading-none">+</span>}
              </button>
              <input ref={fileRef} type="file" accept=".docx,.txt,.md,.pdf" className="hidden"
                onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])} />
              <textarea
                value={input} onChange={(e) => setInput(e.target.value)} rows={1}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                placeholder="Ask Counsel to draft, review, or read back an agreement…"
                className="flex-1 resize-none bg-[#faf7f0] border border-[#d3c8b0] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#c9a96a] max-h-40 leading-relaxed" />
              <button onClick={() => send(input)} disabled={loading || !input.trim()}
                className="shrink-0 h-11 px-5 rounded-lg bg-[#7c2d2d] text-[#f3efe6] text-sm font-medium hover:bg-[#5a1f1f] disabled:opacity-40 transition">
                Send
              </button>
            </div>
          </div>
        </section>

        {/* document rail */}
        <aside className="min-h-0 overflow-y-auto bg-[#efe9da] px-5 py-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-['Fraunces',serif] text-lg font-600 text-[#1c1812]">Document Vault</h2>
            <button onClick={loadDocs} className="text-[11px] font-mono text-[#8a7c5f] hover:text-[#7c2d2d]">refresh</button>
          </div>
          {docs.length === 0 ? (
            <p className="text-sm text-[#8a7c5f]">No documents yet. Draft one in chat or upload a file with the <span className="text-[#7c2d2d]">+</span> button.</p>
          ) : (
            <div className="space-y-3">
              {docs.map((d) => (
                <div key={d.id} className="rounded-xl border border-[#ddd2bb] bg-[#faf7f0] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <button onClick={() => openDoc(d.id)} className="text-left font-medium text-[#26221c] text-sm leading-snug hover:text-[#7c2d2d]">{d.title}</button>
                    <span className={"shrink-0 text-[10px] uppercase tracking-wide font-mono px-2 py-0.5 rounded-full " + (statusStyle[d.status] || "bg-[#e8e1cf] text-[#7a6a45]")}>{d.status}</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-[#8a7c5f] font-mono flex flex-wrap gap-x-2 gap-y-0.5">
                    <span>{d.doc_type}</span>
                    {d.parties?.length ? <span>· {d.parties.join(" / ")}</span> : null}
                    <span>· {d.source}</span>
                  </div>
                  <div className="mt-2.5 flex gap-3 text-[12px]">
                    <button onClick={() => openDoc(d.id)} className="text-[#7c2d2d] hover:underline">Read</button>
                    <a href={q("/clm-download?id=" + d.id)} className="text-[#7c2d2d] hover:underline">Download .docx</a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* viewer drawer */}
      {viewer && (
        <div className="fixed inset-0 z-50 flex justify-end" onClick={() => setViewer(null)}>
          <div className="absolute inset-0 bg-[#1c1812]/40" />
          <div className="relative w-full max-w-2xl h-full bg-[#faf7f0] shadow-2xl overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-[#faf7f0] border-b border-[#ddd2bb] px-7 py-4 flex items-center justify-between">
              <h3 className="font-['Fraunces',serif] text-lg font-600 text-[#1c1812] pr-4">{viewer.title}</h3>
              <button onClick={() => setViewer(null)} className="text-[#8a7c5f] hover:text-[#7c2d2d] text-xl leading-none">×</button>
            </div>
            <div className="px-7 py-6 text-[15px]"><Markdown text={viewer.content || "_(empty)_"} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
