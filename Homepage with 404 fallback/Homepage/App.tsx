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
  // A fake "visitor counter" — pure decoration, like the old days.
  const n = String(((Date.now() / 86400000) | 0) % 1000000).padStart(6, "0");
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
                *** You are visitor number one million *** Best viewed in Netscape Navigator at 800x600 *** Sign my guestbook! ***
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
              No trackers. No popups. No "we value your privacy."<br />Just hand-typed HTML and a teal background that refuses to apologize.
            </p>

            <p style={{ fontSize: "clamp(18px, 5vw, 24px)", fontWeight: 700, color: "#ff0000", margin: "18px 0" }}>
              🚧 Under Construction 🚧
            </p>

            <hr />

            <p style={{ fontSize: 16, fontWeight: 700 }}>What I do here:</p>
            <p style={{ fontSize: 16 }}>
              <a href="/" style={{ color: "#0000ee" }}>make</a>
              {" • "}
              <a href="/" style={{ color: "#0000ee" }}>ship</a>
              {" • "}
              <a href="/" style={{ color: "#0000ee" }}>repeat</a>
            </p>

            <hr />

            <p style={{ fontSize: 14, marginBottom: 6 }}>You are visitor number:</p>
            <Counter />
            <p style={{ fontSize: 13, marginTop: 14, color: "#008000", fontWeight: 700 }}>● STATUS: ONLINE</p>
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
