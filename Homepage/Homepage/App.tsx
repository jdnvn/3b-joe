import { useEffect, useState } from "react";

// Old-web page background — also used for the browser top bar (theme-color).
const BG = "#008080"; // classic teal desktop

function useRetroChrome() {
  useEffect(() => {
    document.body.style.margin = "0";
    document.body.style.background = BG;

    // Make the mobile browser top bar match the page background.
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.content = BG;

    document.title = "Joe's Home Page";
  }, []);
}

function Counter() {
  // Real visitor counter — bumps a persisted hit count once per page load.
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    fetch(apiUrl("/guestbook/hit"))
      .then((r) => r.json())
      .then((d) => setCount(typeof d.count === "number" ? d.count : null))
      .catch(() => setCount(null));
  }, []);
  const n = (count ?? 0).toString().padStart(6, "0");
  return (
    <span style={{ display: "inline-flex", gap: 2, background: "#000", padding: "2px 4px", border: "2px inset #888" }}>
      {n.split("").map((d, i) => (
        <span
          key={i}
          style={{
            color: "#33ff33",
            fontFamily: "'Courier New', monospace",
            fontWeight: 700,
            fontSize: 18,
            width: 13,
            textAlign: "center",
          }}
        >
          {d}
        </span>
      ))}
    </span>
  );
}

// Forward the ?branch= param so fetches hit the same (draft or published) version.
function apiUrl(path: string) {
  const branch = new URLSearchParams(window.location.search).get("branch");
  return branch ? `${path}?branch=${encodeURIComponent(branch)}` : path;
}

// Period-authentic ASCII divider bar.
function AsciiRule() {
  return (
    <p
      style={{
        fontFamily: "'Courier New', monospace",
        color: "#000080",
        fontSize: 13,
        margin: "12px 0",
        overflow: "hidden",
        whiteSpace: "nowrap",
        textAlign: "center",
      }}
    >
      o-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-=-o
    </p>
  );
}

// Classic 88x31 web badges, rendered in pure CSS (no images, no emoji).
function Badge({
  bg,
  fg,
  top,
  bottom,
  href,
  title,
}: {
  bg: string;
  fg: string;
  top: string;
  bottom: string;
  href?: string;
  title?: string;
}) {
  const badge = (
    <span
      style={{
        display: "inline-block",
        width: 88,
        height: 31,
        boxSizing: "border-box",
        background: bg,
        color: fg,
        border: "1px solid #000",
        margin: 3,
        textAlign: "center",
        fontFamily: "'Courier New', monospace",
        fontSize: 9,
        lineHeight: "11px",
        fontWeight: 700,
        verticalAlign: "middle",
        padding: "4px 2px",
        overflow: "hidden",
      }}
    >
      {top}
      <br />
      {bottom}
    </span>
  );

  if (!href) return badge;
  return (
    <a href={href} title={title} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
      {badge}
    </a>
  );
}

const COLIN_URL = "https://cobrien.colin.3b.run/gaia-space?external_id=kFq9GF21tAgmd90jcFsdI";

function BadgeRow() {
  return (
    <div style={{ textAlign: "center", margin: "10px 0" }}>
      <Badge
        bg="#660099"
        fg="#ffff00"
        top="MY PAL COLIN'S"
        bottom="GAIA SPACE >>"
        href={COLIN_URL}
        title="Colin's personal site"
      />
    </div>
  );
}

type Entry = { id: number; name: string; message: string; created_at: string };

function Guestbook() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "ok" | "err"; text: string }>({ kind: "idle", text: "" });
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    try {
      const r = await fetch(apiUrl("/guestbook/entries"));
      const data = await r.json();
      setEntries(data.entries ?? []);
    } catch {
      // leave whatever we had
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function sign(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !message.trim()) {
      setStatus({ kind: "err", text: "Please fill in both your name and a message." });
      return;
    }
    setSubmitting(true);
    setStatus({ kind: "idle", text: "" });
    try {
      const r = await fetch(apiUrl("/guestbook/sign"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, message }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Could not sign.");
      setName("");
      setMessage("");
      setStatus({ kind: "ok", text: "Thanks for signing!" });
      await load();
    } catch (err) {
      setStatus({ kind: "err", text: err instanceof Error ? err.message : "Could not sign." });
    } finally {
      setSubmitting(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    boxSizing: "border-box",
    fontFamily: "'Courier New', monospace",
    fontSize: 13,
    padding: "5px 6px",
    border: "2px inset #c0c0c0",
    background: "#fff",
    color: "#000",
  };

  return (
    <div style={{ textAlign: "left" }}>
      <p style={{ fontSize: 18, fontWeight: 700, textAlign: "center", margin: "0 0 4px" }}>
        Sign My Guestbook
      </p>
      <p style={{ fontSize: 13, textAlign: "center", margin: "0 0 10px", fontFamily: "'Courier New', monospace", color: "#000080" }}>
        {"Say hi! :-)  <3  \\(^o^)/"}
      </p>

      <form onSubmit={sign} style={{ marginBottom: 16 }}>
        <input
          style={{ ...inputStyle, marginBottom: 6 }}
          placeholder="Your name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <textarea
          style={{ ...inputStyle, resize: "vertical", minHeight: 56, marginBottom: 6 }}
          placeholder="Leave a message…"
          maxLength={280}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
        <div style={{ textAlign: "center" }}>
          <button
            type="submit"
            disabled={submitting}
            style={{
              fontFamily: "'Times New Roman', Times, serif",
              fontSize: 15,
              fontWeight: 700,
              padding: "5px 18px",
              border: "2px outset #c0c0c0",
              background: "#d4d0c8",
              cursor: submitting ? "wait" : "pointer",
            }}
          >
            {submitting ? "Signing…" : "Sign it!"}
          </button>
        </div>
        {status.text && (
          <p style={{ textAlign: "center", marginTop: 8, fontSize: 13, fontWeight: 700, color: status.kind === "err" ? "#cc0000" : "#008000" }}>
            {status.text}
          </p>
        )}
      </form>

      <p style={{ fontSize: 13, fontFamily: "'Courier New', monospace", color: "#000080", margin: "0 0 8px" }}>
        --- {entries.length} {entries.length === 1 ? "entry" : "entries"} ---
      </p>

      {loading ? (
        <p style={{ fontSize: 13, fontFamily: "'Courier New', monospace" }}>Loading the book…</p>
      ) : entries.length === 0 ? (
        <p style={{ fontSize: 14, fontStyle: "italic", color: "#444" }}>
          No signatures yet. Be the first!
        </p>
      ) : (
        <div>
          {entries.map((en) => (
            <div
              key={en.id}
              style={{
                border: "2px groove #c0c0c0",
                background: "#fffef0",
                padding: "8px 10px",
                marginBottom: 8,
              }}
            >
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.4, wordWrap: "break-word" }}>
                {en.message}
              </p>
              <p style={{ margin: "6px 0 0", fontSize: 12, fontFamily: "'Courier New', monospace", color: "#555" }}>
                — <b style={{ color: "#000080" }}>{en.name}</b>, {en.created_at} UTC
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Home() {
  return (
    <table
      cellPadding={0}
      cellSpacing={0}
      style={{
        margin: "16px auto",
        width: "92%",
        maxWidth: 600,
        tableLayout: "fixed",
        background: "#ffffff",
        border: "3px ridge #c0c0c0",
        fontFamily: "'Times New Roman', Times, serif",
        color: "#000",
      }}
    >
      <tbody>
        <tr>
          <td style={{ background: "#000080", color: "#ffff00", textAlign: "center", padding: "10px 6px", fontWeight: 700, fontSize: "clamp(20px, 6vw, 32px)" }}>
            Welcome to Joe's Home Page
          </td>
        </tr>

        <tr>
          <td style={{ background: "#c0c0c0", padding: "4px 8px", borderBottom: "2px solid #808080", overflow: "hidden" }}>
            <marquee scrollAmount={5}>
              <span style={{ fontFamily: "'Courier New', monospace", fontSize: 13 }}>
                Best viewed in Netscape Navigator at 800x600 — Sign my guestbook!
              </span>
            </marquee>
          </td>
        </tr>

        <tr>
          <td style={{ padding: "18px 16px", textAlign: "center" }}>
            <p style={{ fontSize: "clamp(18px, 5vw, 26px)", lineHeight: 1.4, fontWeight: 700 }}>
              This page was intentionally left rad.
            </p>
            <p style={{ fontSize: 14, lineHeight: 1.5, color: "#444", fontFamily: "'Courier New', monospace" }}>
              This is my corner of the web.
            </p>

            <p style={{ fontSize: "clamp(18px, 5vw, 24px)", fontWeight: 700, color: "#ff0000", margin: "18px 0" }}>
              Under Construction
            </p>

            <AsciiRule />

            <p style={{ fontSize: 16, fontWeight: 700 }}>Links:</p>
            <p style={{ fontSize: 16 }}>
              <a href="/" style={{ color: "#0000ee" }}>Home</a>
              {" • "}
              <a href="/" style={{ color: "#0000ee" }}>About</a>
              {" • "}
              <a href="/" style={{ color: "#0000ee" }}>Contact</a>
            </p>

            <AsciiRule />

            <p style={{ fontSize: 14, marginBottom: 6 }}>You are visitor number:</p>
            <Counter />
            <p style={{ fontSize: 13, marginTop: 14, color: "#008000", fontWeight: 700 }}>● STATUS: ONLINE</p>

            <BadgeRow />
          </td>
        </tr>

        <tr>
          <td style={{ padding: "16px 16px 20px" }}>
            <AsciiRule />
            <Guestbook />
          </td>
        </tr>

        <tr>
          <td style={{ background: "#c0c0c0", borderTop: "2px solid #808080", textAlign: "center", padding: 8, fontSize: 11, fontFamily: "'Courier New', monospace", wordWrap: "break-word" }}>
            Last updated {new Date().getFullYear()} &mdash; Copyright © Joe. All rights reserved.
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function NotFound({ path }: { path: string }) {
  return (
    <table
      cellPadding={0}
      cellSpacing={0}
      style={{
        margin: "16px auto",
        width: "92%",
        maxWidth: 600,
        tableLayout: "fixed",
        background: "#ffffff",
        border: "3px ridge #c0c0c0",
        fontFamily: "'Times New Roman', Times, serif",
        color: "#000",
        textAlign: "center",
      }}
    >
      <tbody>
        <tr>
          <td style={{ background: "#000080", color: "#ffff00", padding: "10px 6px", fontWeight: 700, fontSize: "clamp(18px, 5.5vw, 28px)" }}>
            Error 404 — Not Found
          </td>
        </tr>
        <tr>
          <td style={{ padding: "24px 16px", wordWrap: "break-word" }}>
            <p style={{ fontSize: 60, fontWeight: 700, color: "#ff0000", margin: "8px 0" }}>404</p>
            <p style={{ fontSize: 18 }}>The page you requested could not be found on this server.</p>
            <p style={{ fontSize: 15 }}>
              <code style={{ background: "#ffff99", padding: "2px 4px", fontFamily: "'Courier New', monospace" }}>{path}</code>
            </p>
            <hr />
            <p style={{ fontSize: 16 }}>
              <a href="/" style={{ color: "#0000ee", fontWeight: 700 }}>« Return to the home page »</a>
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export default function App() {
  useRetroChrome();
  const [path] = useState(() => window.location.pathname);
  const isHome = path === "/" || path === "";

  return (
    <div style={{ minHeight: "100vh", background: BG, paddingBottom: 1 }}>
      {isHome ? <Home /> : <NotFound path={path} />}
    </div>
  );
}
