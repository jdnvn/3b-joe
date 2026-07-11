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
};

type Full = Summary & { to_addr: string | null; body: string; body_html: string | null };

type Draft = { to: string; subject: string; body: string };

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
// the parent measure the rendered height. Links open in a new tab.
function HtmlEmail({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(240);

  const srcDoc = useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">` +
      `<style>` +
      `html,body{margin:0;padding:0;background:#faf7f0;` +
      `color:#2b2622;font-family:Newsreader,Georgia,serif;font-size:16px;line-height:1.55;` +
      `word-break:break-word;overflow-wrap:anywhere;}` +
      `body{padding:2px 2px 8px;}` +
      `img{max-width:100%!important;height:auto!important;}` +
      `table{max-width:100%!important;}` +
      `a{color:#a23b2d;}` +
      `*{max-width:100%;box-sizing:border-box;}` +
      `</style></head><body>${html}</body></html>`,
    [html],
  );

  const resize = useCallback(() => {
    const doc = ref.current?.contentDocument;
    if (doc?.documentElement) {
      setHeight(Math.min(3000, doc.documentElement.scrollHeight + 8));
    }
  }, []);

  return (
    <iframe
      ref={ref}
      title="Email content"
      srcDoc={srcDoc}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={() => {
        resize();
        // Images loading after parse can grow the document.
        setTimeout(resize, 300);
      }}
      className="w-full border-0 bg-transparent"
      style={{ height }}
    />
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
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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
      <div className="relative mx-auto max-w-6xl px-5 py-8">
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
              ✎ Compose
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

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          {/* List */}
          <section className="min-w-0">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.3em] text-fade">
                Received
              </h2>
              <button
                onClick={sync}
                disabled={syncing}
                className="font-mono text-[11px] uppercase tracking-[0.2em] text-fade transition-colors hover:text-ink disabled:opacity-50"
              >
                {syncing ? "syncing…" : "↻ sync gmail"}
              </button>
            </div>

            {loading ? (
              <p className="font-mono text-sm text-fade">Opening the mailbag…</p>
            ) : messages.length === 0 ? (
              <div className="border border-dashed border-rule bg-card/50 px-6 py-16 text-center">
                <p className="font-display text-2xl">No mail yet</p>
                <p className="mt-2 font-mono text-xs text-fade">
                  Messages sent to the inbox address appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-rule border-y border-rule">
                {messages.map((m) => {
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
                            <span
                              className={`truncate font-mono text-xs uppercase tracking-wide ${
                                m.is_read ? "text-fade" : "text-ink"
                              }`}
                            >
                              {s.name}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-fade">
                              {whenLabel(m)}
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
                        className="absolute right-2 top-1/2 -translate-y-1/2 border border-transparent px-2 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-fade opacity-0 transition-all hover:border-stamp hover:text-stamp group-hover/row:opacity-100"
                      >
                        ✕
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
                  ← Back to inbox
                </button>
              )}
              {!open ? (
                <div className="flex h-[60vh] flex-col items-center justify-center border border-rule bg-card text-center">
                  <div className="font-display text-6xl text-rule">✉</div>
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
                    <h2 className="font-display text-3xl font-semibold leading-tight">
                      {open.subject}
                    </h2>
                    <div className="mt-4 space-y-1">
                      {(() => {
                        const s = parseSender(open.from_addr);
                        return (
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono text-[11px] uppercase tracking-wide text-fade">
                              From
                            </span>
                            <span className="font-medium text-ink">{s.name}</span>
                            <span className="font-mono text-xs text-fade">&lt;{s.email}&gt;</span>
                          </div>
                        );
                      })()}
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
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
                    <EmailBody message={open} />
                  </div>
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
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border border-ink bg-ink px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-paper shadow-lg">
          ✓ {sentNote}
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
                className="font-mono text-sm text-fade transition-colors hover:text-stamp"
              >
                ✕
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
                className="bg-ink px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-paper transition-colors hover:bg-stamp disabled:opacity-50"
              >
                {sending ? "sending…" : "send →"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
