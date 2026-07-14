import { useEffect, useMemo, useState, useCallback, useRef } from "react";

// Carry the branch query param through to same-origin API calls so drafts hit
// the right branch.
const BRANCH = new URLSearchParams(window.location.search).get("branch");

// The deliverable inbox address. On a draft branch, mail must be sent to the
// branch-tagged sub-address so it routes to this branch.
const INBOX_ADDRESS = BRANCH
  ? `inbox+${BRANCH}@joe.original.3b.run`
  : "inbox@joe.original.3b.run";

const qs = (extra: Record<string, string> = {}) => {
  const p = new URLSearchParams(extra);
  if (BRANCH) p.set("branch", BRANCH);
  const s = p.toString();
  return s ? `?${s}` : "";
};

type Summary = {
  id: number;
  from_addr: string;
  subject: string;
  date_hdr: string | null;
  received_at: string;
  is_read: number;
  preview: string;
  attachment_count?: number;
  source?: "gmail" | "forwarded";
};

type Full = Summary & {
  to_addr: string | null;
  body: string;
  body_html: string | null;
  attachments?: AttachmentMeta[];
};

type AttachmentMeta = {
  id: number;
  filename: string | null;
  content_type: string | null;
  size: number;
};

type Draft = { to: string; subject: string; body: string };

type SourceFilter = "all" | "gmail" | "forwarded";

const SOURCE_TABS: { id: SourceFilter; label: string }[] = [
  { id: "all", label: "All mail" },
  { id: "gmail", label: "Gmail" },
  { id: "forwarded", label: "Forwarded" },
];

function sourceLabel(source: Summary["source"]): string {
  return source === "gmail" ? "Gmail" : "Forwarded";
}

// --- inline SVG icons (stroke inherits currentColor) ----------------------
type IconProps = { className?: string };
const svgBase = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const PencilIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const RefreshIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v5h-5" />
  </svg>
);

const MailIcon = ({ className = "h-14 w-14" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </svg>
);

const PaperclipIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="M21.44 11.05 12.25 20.24a5 5 0 0 1-7.07-7.07l9.19-9.19a3 3 0 0 1 4.24 4.24l-9.2 9.19a1 1 0 0 1-1.41-1.41l8.48-8.49" />
  </svg>
);

const CloseIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

const CheckIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

const ArrowLeftIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="M19 12H5M12 19l-7-7 7-7" />
  </svg>
);

const ArrowRightIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="M5 12h14M12 5l7 7-7 7" />
  </svg>
);

const ChevronDownIcon = ({ className = "h-3.5 w-3.5" }: IconProps) => (
  <svg {...svgBase} className={className} aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

// File-type icons keyed off content type, replacing emoji glyphs.
function FileIcon({ contentType, className = "h-5 w-5" }: { contentType: string | null; className?: string }) {
  const t = (contentType ?? "").toLowerCase();
  if (t.startsWith("image/")) {
    return (
      <svg {...svgBase} className={className} aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="9" cy="9" r="1.5" />
        <path d="m21 15-5-5L5 21" />
      </svg>
    );
  }
  if (t.startsWith("audio/")) {
    return (
      <svg {...svgBase} className={className} aria-hidden="true">
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
    );
  }
  if (t.startsWith("video/")) {
    return (
      <svg {...svgBase} className={className} aria-hidden="true">
        <rect x="2" y="5" width="14" height="14" rx="2" />
        <path d="m16 10 6-3v10l-6-3Z" />
      </svg>
    );
  }
  if (t.includes("zip") || t.includes("compressed") || t.includes("tar")) {
    return (
      <svg {...svgBase} className={className} aria-hidden="true">
        <path d="M4 4h16v16H4z" />
        <path d="M12 4v4M12 10v2M12 14v2" />
      </svg>
    );
  }
  if (t.includes("spreadsheet") || t.includes("excel") || t.includes("csv")) {
    return (
      <svg {...svgBase} className={className} aria-hidden="true">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h8M10 13v4M14 13v4" />
      </svg>
    );
  }
  // Generic document (pdf, text, and everything else).
  return (
    <svg {...svgBase} className={className} aria-hidden="true">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </svg>
  );
}

function parseSender(raw: string) {
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m && m[1].trim()) return { name: m[1].trim(), email: m[2].trim() };
  const email = raw.replace(/[<>]/g, "").trim();
  return { name: email.split("@")[0] || email, email };
}

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function whenLabel(s: Summary) {
  const d = new Date(s.received_at);
  if (Number.isNaN(d.getTime())) return s.date_hdr ?? "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Turn a plain-text body into React nodes: escape nothing (React does it),
// preserve line breaks, and make URLs / emails clickable.
function LinkifiedText({ text }: { text: string }) {
  const pattern = /(https?:\/\/[^\s<>()]+|www\.[^\s<>()]+|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = pattern.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const raw = m[0];
    const isEmail = raw.includes("@") && !raw.startsWith("http") && !raw.startsWith("www.");
    const href = isEmail ? `mailto:${raw}` : raw.startsWith("http") ? raw : `https://${raw}`;
    nodes.push(
      <a
        key={key++}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-stamp underline decoration-stamp/40 underline-offset-2 hover:decoration-stamp break-words"
      >
        {raw}
      </a>,
    );
    last = m.index + raw.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <div className="whitespace-pre-wrap break-words font-body text-[1.05rem] leading-relaxed text-ink/90">{nodes}</div>;
}

// Render an HTML email inside a sandboxed, auto-sizing iframe. The sandbox omits
// allow-scripts, so no email JavaScript ever runs; allow-same-origin only lets
// the parent measure and fit the rendered content. Links open in a new tab.
//
// Newsletters are almost always authored at a fixed width (~600px). Rather than
// forcing everything to 100% (which distorts layout and shrinks text unevenly),
// we let the email lay out at its natural width and then scale the whole document
// down uniformly to fit the reader — exactly how Apple Mail fits wide mail to a
// phone screen. Text stays crisp and proportions are preserved.
function HtmlEmail({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(320);

  const srcDoc = useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">` +
      `<style>` +
      `html{margin:0;padding:0;background:#fff;}` +
      `body{margin:0;padding:16px;background:#fff;` +
      `color:#1d1d1f;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;` +
      `font-size:16px;line-height:1.5;-webkit-text-size-adjust:100%;}` +
      `img{max-width:100%;height:auto;}` +
      `a{color:#0a66c2;}` +
      `</style></head><body>${html}</body></html>`,
    [html],
  );

  const resize = useCallback(() => {
    const iframe = ref.current;
    const doc = iframe?.contentDocument;
    const body = doc?.body;
    if (!iframe || !body) return;

    // Reset any prior scaling before measuring the natural layout.
    body.style.transform = "";
    body.style.transformOrigin = "top left";
    body.style.width = "";

    const containerWidth = iframe.clientWidth;
    const naturalWidth = Math.max(body.scrollWidth, doc.documentElement.scrollWidth);

    let scale = 1;
    if (naturalWidth > containerWidth + 1) {
      scale = containerWidth / naturalWidth;
      // Pin the body to its natural width so scaling shrinks a stable layout.
      body.style.width = `${naturalWidth}px`;
      body.style.transform = `scale(${scale})`;
    }

    // Transforms don't change layout metrics, so scrollHeight is the unscaled
    // height; multiply by the scale to get the visual height.
    const naturalHeight = Math.max(body.scrollHeight, doc.documentElement.scrollHeight);
    setHeight(Math.min(8000, Math.ceil(naturalHeight * scale) + 4));
  }, []);

  useEffect(() => {
    const iframe = ref.current;
    if (!iframe || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => resize());
    ro.observe(iframe);
    return () => ro.disconnect();
  }, [resize]);

  return (
    <iframe
      ref={ref}
      title="Email content"
      srcDoc={srcDoc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={() => {
        resize();
        // Images loading after parse can grow / reflow the document.
        setTimeout(resize, 300);
        setTimeout(resize, 1000);
      }}
      className="w-full border-0 bg-white"
      style={{ height }}
    />
  );
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function Attachments({ items }: { items: AttachmentMeta[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-6 border-t border-rule pt-5">
      <div className="mb-3 font-mono text-[10px] uppercase tracking-[0.3em] text-fade">
        {items.length} attachment{items.length > 1 ? "s" : ""}
      </div>
      <ul className="flex flex-wrap gap-2">
        {items.map((a) => (
          <li key={a.id}>
            <a
              href={`/inbox-attachment${qs({ id: String(a.id) })}`}
              download={a.filename ?? undefined}
              className="group inline-flex items-center gap-3 border border-rule bg-paper px-3 py-2 transition-colors hover:border-ink"
            >
              <span className="text-ink/70 group-hover:text-ink">
                <FileIcon contentType={a.content_type} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block max-w-[16rem] truncate font-body text-sm text-ink">
                  {a.filename || "attachment"}
                </span>
                <span className="block font-mono text-[10px] uppercase tracking-[0.15em] text-fade">
                  {formatBytes(a.size)} · download
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmailBody({ message }: { message: Full }) {
  if (message.body_html && message.body_html.trim()) {
    return <HtmlEmail html={message.body_html} />;
  }
  if (message.body && message.body.trim()) {
    return <LinkifiedText text={message.body} />;
  }
  return <p className="font-mono text-sm text-fade">(this message has no body)</p>;
}

export default function App() {
  const [messages, setMessages] = useState<Summary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [open, setOpen] = useState<Full | null>(null);
  // On narrow screens the From/To/Date block is collapsed by default so the
  // message body is visible without scrolling past a tall header.
  const [metaOpen, setMetaOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<SourceFilter>("all");

  const [draft, setDraft] = useState<Draft | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentNote, setSentNote] = useState<string | null>(null);

  const openCompose = useCallback(() => {
    setSendError(null);
    setDraft({ to: "", subject: "", body: "" });
  }, []);

  const replyTo = useCallback((msg: Full) => {
    const s = parseSender(msg.from_addr);
    const subj = /^re:/i.test(msg.subject) ? msg.subject : `Re: ${msg.subject}`;
    const quoted = msg.body
      ? `\n\n— On ${msg.date_hdr ?? new Date(msg.received_at).toLocaleString()}, ${s.name} wrote:\n` +
        msg.body
          .split("\n")
          .map((l) => `> ${l}`)
          .join("\n")
      : "";
    setSendError(null);
    setDraft({ to: s.email, subject: subj, body: quoted });
  }, []);

  const sendDraft = useCallback(async () => {
    if (!draft) return;
    if (!draft.to.trim() || !draft.subject.trim()) {
      setSendError("Recipient and subject are required.");
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      const res = await fetch(`/send-email${qs()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: draft.to.trim(),
          subject: draft.subject.trim(),
          text: draft.body,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setDraft(null);
      setSentNote(`Sent to ${draft.to.trim()}`);
      setTimeout(() => setSentNote(null), 3000);
    } catch (e: any) {
      setSendError(e?.message ?? "Failed to send");
    } finally {
      setSending(false);
    }
  }, [draft]);

  const copyAddress = useCallback(() => {
    navigator.clipboard?.writeText(INBOX_ADDRESS).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      },
      () => {},
    );
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/inbox-api${qs()}`, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setMessages(data.messages ?? []);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      await fetch(`/inbox-sync${qs()}`, { headers: { Accept: "application/json" } });
    } catch {
      /* the subsequent load() surfaces any error */
    } finally {
      setSyncing(false);
      await load();
    }
  }, [load]);

  useEffect(() => {
    // Render the cached mailbox instantly, then fetch new mail from Gmail in the
    // background (deduped by UID) and refresh the list once it lands.
    load();
    sync();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [sync, load]);

  const openMessage = useCallback(
    async (id: number) => {
      setSelectedId(id);
      setOpen(null);
      setMetaOpen(false);
      try {
        const res = await fetch(`/inbox-api${qs({ id: String(id) })}`);
        const data = await res.json();
        setOpen(data.message);
        if (data.message && !data.message.is_read) {
          setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, is_read: 1 } : m)));
          fetch(`/inbox-mark-read${qs()}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, read: true }),
          }).catch(() => {});
        }
      } catch {
        /* ignore */
      }
    },
    [],
  );

  const toggleRead = useCallback(
    async (id: number, makeRead: boolean) => {
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, is_read: makeRead ? 1 : 0 } : m)));
      if (open?.id === id) setOpen({ ...open, is_read: makeRead ? 1 : 0 });
      await fetch(`/inbox-mark-read${qs()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, read: makeRead }),
      }).catch(() => {});
    },
    [open],
  );

  const deleteMessage = useCallback(
    async (id: number) => {
      if (!window.confirm("Delete this message? This cannot be undone.")) return;
      setMessages((prev) => prev.filter((m) => m.id !== id));
      setSelectedId((cur) => (cur === id ? null : cur));
      setOpen((cur) => (cur?.id === id ? null : cur));
      await fetch(`/inbox-delete${qs()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      }).catch(() => {});
    },
    [],
  );

  const unread = useMemo(() => messages.filter((m) => !m.is_read).length, [messages]);

  const counts = useMemo(() => {
    let gmail = 0;
    let forwarded = 0;
    for (const m of messages) {
      if (m.source === "gmail") gmail++;
      else forwarded++;
    }
    return { all: messages.length, gmail, forwarded };
  }, [messages]);

  const visibleMessages = useMemo(
    () =>
      filter === "all"
        ? messages
        : messages.filter((m) => (m.source ?? "forwarded") === filter),
    [messages, filter],
  );

  return (
    <div className="min-h-screen bg-paper text-ink font-body selection:bg-stamp/20">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.04] mix-blend-multiply"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, #000 1px, transparent 0)",
          backgroundSize: "4px 4px",
        }}
      />
      <div className="relative mx-auto max-w-7xl px-5 py-8">
        {/* Masthead */}
        <header className="mb-7 border-b-2 border-ink pb-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.4em] text-fade">
                Poste Restante · Vol. I
              </div>
              <h1 className="font-display text-5xl font-black leading-none tracking-tight sm:text-6xl">
                My Inbox
              </h1>
            </div>
            <div className="hidden text-right sm:block">
              <div className="font-display text-4xl font-semibold leading-none text-stamp">
                {unread}
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-fade">
                unread · {messages.length} total
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={openCompose}
              className="inline-flex items-center gap-2 bg-ink px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-paper transition-colors hover:bg-stamp"
            >
              <PencilIcon className="h-3.5 w-3.5" />
              Compose
            </button>
            <span className="ml-1 font-mono text-[10px] uppercase tracking-[0.25em] text-fade">
              Forward mail to
            </span>
            <button
              onClick={copyAddress}
              title="Copy address"
              className="group inline-flex items-center gap-2 border border-rule bg-card px-2.5 py-1 font-mono text-xs text-ink transition-colors hover:border-ink"
            >
              <span>{INBOX_ADDRESS}</span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-fade group-hover:text-ink">
                {copied ? "copied" : "copy"}
              </span>
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-4 border border-stamp/40 bg-stamp/5 px-4 py-3 font-mono text-sm text-stamp">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
          {/* List */}
          <section className="min-w-0">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-fade">
                Received
              </h2>
              <button
                onClick={sync}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fade transition-colors hover:text-ink disabled:opacity-50"
              >
                <RefreshIcon className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "syncing…" : "sync gmail"}
              </button>
            </div>

            {/* Source filter tabs */}
            <div className="mb-4 flex flex-wrap gap-1 border border-rule bg-card/60 p-1">
              {SOURCE_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setFilter(tab.id)}
                    className={`flex-1 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] transition-colors ${
                      active
                        ? "bg-ink text-paper"
                        : "text-fade hover:text-ink"
                    }`}
                  >
                    {tab.label}
                    <span className={`ml-1.5 ${active ? "text-paper/70" : "text-fade/70"}`}>
                      {counts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            {loading ? (
              <p className="font-mono text-sm text-fade">Opening the mailbag…</p>
            ) : visibleMessages.length === 0 ? (
              <div className="border border-dashed border-rule bg-card/50 px-6 py-16 text-center">
                <p className="font-display text-2xl">
                  {messages.length === 0 ? "No mail yet" : "Nothing here"}
                </p>
                <p className="mt-2 font-mono text-xs text-fade">
                  {messages.length === 0
                    ? "Messages sent to the inbox address appear here."
                    : `No ${filter === "gmail" ? "Gmail" : "forwarded"} messages.`}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-rule border-y border-rule">
                {visibleMessages.map((m) => {
                  const s = parseSender(m.from_addr);
                  const active = m.id === selectedId;
                  return (
                    <li key={m.id} className="group/row relative">
                      <button
                        onClick={() => openMessage(m.id)}
                        className={`group flex w-full items-start gap-3 py-4 pl-2 pr-12 text-left transition-colors ${
                          active ? "bg-ink/[0.06]" : "hover:bg-ink/[0.03]"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                            m.is_read
                              ? "bg-rule/50 text-fade"
                              : "bg-stamp text-paper"
                          }`}
                        >
                          {initials(s.name)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="flex min-w-0 items-baseline gap-1.5">
                              <span
                                className={`truncate font-mono text-xs uppercase tracking-wide ${
                                  m.is_read ? "text-fade" : "text-ink"
                                }`}
                              >
                                {s.name}
                              </span>
                              <span
                                className={`shrink-0 border px-1 py-px font-mono text-[8px] uppercase tracking-[0.15em] ${
                                  m.source === "gmail"
                                    ? "border-stamp/40 text-stamp"
                                    : "border-rule text-fade"
                                }`}
                              >
                                {sourceLabel(m.source)}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              {!!m.attachment_count && (
                                <span
                                  title={`${m.attachment_count} attachment${m.attachment_count > 1 ? "s" : ""}`}
                                  className="text-fade"
                                >
                                  <PaperclipIcon className="h-3 w-3" />
                                </span>
                              )}
                              <span className="font-mono text-[10px] text-fade">
                                {whenLabel(m)}
                              </span>
                            </span>
                          </span>
                          <span
                            className={`mt-1 block truncate font-display text-lg leading-snug ${
                              m.is_read ? "font-normal text-ink/70" : "font-semibold text-ink"
                            }`}
                          >
                            {!m.is_read && (
                              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-stamp align-middle" />
                            )}
                            {m.subject}
                          </span>
                          <span className="mt-0.5 block truncate text-sm text-fade">
                            {m.preview}
                          </span>
                        </span>
                      </button>
                      <button
                        onClick={() => deleteMessage(m.id)}
                        title="Delete message"
                        aria-label="Delete message"
                        className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center border border-transparent px-2 py-1.5 text-fade opacity-0 transition-all hover:border-stamp hover:text-stamp group-hover/row:opacity-100"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Reader */}
          <section
            className={`min-w-0 ${
              open
                ? "fixed inset-0 z-40 overflow-y-auto bg-paper px-4 py-6 lg:static lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0"
                : "hidden lg:block"
            }`}
          >
            <div className="sticky top-8">
              {open && (
                <button
                  onClick={() => {
                    setOpen(null);
                    setSelectedId(null);
                  }}
                  className="mb-4 inline-flex items-center gap-2 border border-rule px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fade transition-colors hover:border-ink hover:text-ink lg:hidden"
                >
                  <ArrowLeftIcon className="h-3.5 w-3.5" />
                  Back to inbox
                </button>
              )}
              {!open ? (
                <div className="flex h-[60vh] flex-col items-center justify-center border border-rule bg-card text-center">
                  <div className="text-rule">
                    <MailIcon className="h-16 w-16" />
                  </div>
                  <p className="mt-4 font-mono text-xs uppercase tracking-[0.3em] text-fade">
                    Select a letter to read
                  </p>
                </div>
              ) : (
                <article className="flex max-h-[calc(100vh-4rem)] flex-col border border-rule bg-card shadow-[6px_6px_0_0_rgba(28,23,20,0.08)]">
                  <div className="shrink-0 border-b border-rule px-6 pt-6 pb-5">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-fade">
                        Letter № {open.id}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => replyTo(open)}
                          className="border border-ink bg-ink px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-paper transition-colors hover:bg-stamp hover:border-stamp"
                        >
                          reply
                        </button>
                        <button
                          onClick={() => toggleRead(open.id, !open.is_read)}
                          className="border border-rule px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-fade transition-colors hover:border-ink hover:text-ink"
                        >
                          {open.is_read ? "mark unread" : "mark read"}
                        </button>
                        <button
                          onClick={() => deleteMessage(open.id)}
                          className="border border-rule px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-fade transition-colors hover:border-stamp hover:text-stamp"
                        >
                          delete
                        </button>
                      </div>
                    </div>
                    <h2 className="font-display text-xl font-semibold leading-tight sm:text-3xl">
                      {open.subject}
                    </h2>
                    {(() => {
                      const s = parseSender(open.from_addr);
                      return (
                        <>
                          {/* Compact sender line + toggle — always visible.
                              The toggle only shows on mobile; on lg the full
                              details are shown unconditionally. */}
                          <button
                            onClick={() => setMetaOpen((v) => !v)}
                            aria-expanded={metaOpen}
                            className="mt-3 flex w-full items-center gap-2 text-left lg:hidden"
                          >
                            <span className="min-w-0 flex-1 truncate">
                              <span className="font-medium text-ink">{s.name}</span>{" "}
                              <span className="font-mono text-xs text-fade">&lt;{s.email}&gt;</span>
                            </span>
                            <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.2em] text-fade">
                              {metaOpen ? "less" : "details"}
                            </span>
                            <ChevronDownIcon
                              className={`h-3.5 w-3.5 shrink-0 text-fade transition-transform ${
                                metaOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          <div
                            className={`mt-4 space-y-1 ${metaOpen ? "block" : "hidden"} lg:block`}
                          >
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-[11px] uppercase tracking-wide text-fade">
                                From
                              </span>
                              <span className="font-medium text-ink">{s.name}</span>
                              <span className="font-mono text-xs text-fade">&lt;{s.email}&gt;</span>
                            </div>
                            {open.to_addr && (
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono text-[11px] uppercase tracking-wide text-fade">
                                  To
                                </span>
                                <span className="font-mono text-xs text-fade">{open.to_addr}</span>
                              </div>
                            )}
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-[11px] uppercase tracking-wide text-fade">
                                Date
                              </span>
                              <span className="font-mono text-xs text-fade">
                                {open.date_hdr ?? new Date(open.received_at).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                  {(() => {
                    const isHtml = !!(open.body_html && open.body_html.trim());
                    return (
                      <div
                        className={`min-h-0 flex-1 overflow-y-auto ${
                          isHtml ? "bg-white px-0 py-0" : "px-6 py-6"
                        }`}
                      >
                        <EmailBody message={open} />
                        {open.attachments && open.attachments.length > 0 && (
                          <div className={isHtml ? "px-6 pb-6" : ""}>
                            <Attachments items={open.attachments} />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </article>
              )}
            </div>
          </section>
        </div>

        <footer className="mt-10 border-t border-rule pt-4 text-center font-mono text-[10px] uppercase tracking-[0.3em] text-fade">
          Delivered by 3B · refreshes every 15s
        </footer>
      </div>

      {sentNote && (
        <div className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 border border-ink bg-ink px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-paper shadow-lg">
          <CheckIcon className="h-3.5 w-3.5" />
          {sentNote}
        </div>
      )}

      {draft && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 px-4 py-10 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !sending) setDraft(null);
          }}
        >
          <div className="w-full max-w-xl border border-ink bg-card shadow-[8px_8px_0_0_rgba(28,23,20,0.15)]">
            <div className="flex items-center justify-between border-b border-rule px-6 py-4">
              <h2 className="font-display text-2xl font-semibold">New Letter</h2>
              <button
                onClick={() => !sending && setDraft(null)}
                aria-label="Close"
                className="flex items-center text-fade transition-colors hover:text-stamp"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-fade">
                  To
                </span>
                <input
                  type="email"
                  value={draft.to}
                  onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                  placeholder="name@example.com"
                  className="mt-1 w-full border border-rule bg-paper px-3 py-2 font-body text-ink outline-none focus:border-ink"
                />
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-fade">
                  Subject
                </span>
                <input
                  type="text"
                  value={draft.subject}
                  onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                  className="mt-1 w-full border border-rule bg-paper px-3 py-2 font-body text-ink outline-none focus:border-ink"
                />
              </label>
              <label className="block">
                <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-fade">
                  Message
                </span>
                <textarea
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  rows={9}
                  className="mt-1 w-full resize-y border border-rule bg-paper px-3 py-2 font-body text-ink outline-none focus:border-ink"
                />
              </label>
              {sendError && (
                <div className="border border-stamp/40 bg-stamp/5 px-3 py-2 font-mono text-xs text-stamp">
                  {sendError}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-rule px-6 py-4">
              <button
                onClick={() => !sending && setDraft(null)}
                className="border border-rule px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fade transition-colors hover:border-ink hover:text-ink"
              >
                cancel
              </button>
              <button
                onClick={sendDraft}
                disabled={sending}
                className="inline-flex items-center gap-2 bg-ink px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-paper transition-colors hover:bg-stamp disabled:opacity-50"
              >
                {sending ? "sending…" : "send"}
                {!sending && <ArrowRightIcon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
