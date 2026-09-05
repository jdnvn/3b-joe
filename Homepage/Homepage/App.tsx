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
function Badge({ bg, fg, top, bottom }: { bg: string; fg: string; top: string; bottom: string }) {
  return (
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
}

function BadgeRow() {
  return (
    <div style={{ textAlign: "center", margin: "10px 0" }}>
      <Badge bg="#000000" fg="#00ff00" top="BEST VIEWED IN" bottom="NETSCAPE 4.0" />
      <Badge bg="#0000aa" fg="#ffff00" top="MADE WITH" bottom="NOTEPAD" />
      <Badge bg="#cccccc" fg="#cc0000" top="VALID" bottom="HTML 4.0" />
      <Badge bg="#003366" fg="#ffffff" top="800x600" bottom="OPTIMIZED" />
    </div>
  );
}

type PublicPage = { title: string; url: string; workflow: string };

// Live index of the webpage links published in the Joe space.
function PublicPages() {
  const [pages, setPages] = useState<PublicPage[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(apiUrl("/public-pages"))
      .then((r) => {
        if (!r.ok) throw new Error(`status ${r.status}`);
        return r.json();
      })
      .then((d) => setPages(Array.isArray(d.pages) ? d.pages : []))
      .catch(() => setFailed(true));
  }, []);

  const here = window.location.pathname;
  const mono = "'Courier New', monospace";

  function pathOf(url: string) {
    try {
      return new URL(url).pathname;
    } catch {
      return url;
    }
  }

  return (
    <div
      style={{
        border: "3px ridge #c0c0c0",
        background: "#d4d0c8",
        margin: "10px 0",
        textAlign: "left",
      }}
    >
      <div
        style={{
          background: "#000080",
          color: "#ffff00",
          fontFamily: mono,
          fontWeight: 700,
          fontSize: 13,
          letterSpacing: 1,
          padding: "4px 8px",
          textAlign: "center",
        }}
      >
        ***  MY COOL LINKS  ***
      </div>

      <div style={{ background: "#ffffff", border: "2px inset #c0c0c0", margin: 6, padding: "8px 10px" }}>
        {failed ? (
          <p style={{ margin: 0, fontFamily: mono, fontSize: 13, color: "#cc0000", fontWeight: 700 }}>
            ! ERROR: could not load the link list. Try again later.
          </p>
        ) : pages === null ? (
          <p style={{ margin: 0, fontFamily: mono, fontSize: 13, color: "#000080" }}>
            Loading links, please wait...
          </p>
        ) : pages.length === 0 ? (
          <p style={{ margin: 0, fontFamily: mono, fontSize: 13, fontStyle: "italic", color: "#444" }}>
            No other pages on this server yet. Check back soon!
          </p>
        ) : (
          <table cellPadding={0} cellSpacing={0} style={{ width: "100%", tableLayout: "fixed" }}>
            <tbody>
              {pages.map((p) => {
                const path = pathOf(p.url);
                const samePage = path === here;
                return (
                  <tr key={p.url}>
                    <td
                      style={{
                        width: 26,
                        verticalAlign: "top",
                        fontFamily: mono,
                        fontSize: 13,
                        fontWeight: 700,
                        color: "#000080",
                        paddingTop: 3,
                      }}
                    >
                      {samePage ? "=>" : ">>"}
                    </td>
                    <td style={{ padding: "2px 0", wordWrap: "break-word" }}>
                      {samePage ? (
                        <span style={{ fontSize: 16, fontWeight: 700 }}>
                          {p.title} <span style={{ fontFamily: mono, fontSize: 11, color: "#cc0000" }}>[YOU ARE HERE]</span>
                        </span>
                      ) : (
                        <a
                          href={p.url}
                          style={{ fontSize: 16, color: "#0000ee", fontWeight: 700 }}
                          title={p.workflow || undefined}
                        >
                          {p.title}
                        </a>
                      )}
                      <br />
                      <span style={{ fontFamily: mono, fontSize: 11, color: "#555" }}>{path}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div
        style={{
          fontFamily: mono,
          fontSize: 11,
          color: "#000080",
          textAlign: "center",
          padding: "0 6px 6px",
        }}
      >
        {pages && pages.length > 0
          ? `[ ${pages.length} ${pages.length === 1 ? "site" : "sites"} in this web ring ]`
          : "[ web ring ]"}
      </div>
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

            <PublicPages />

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
