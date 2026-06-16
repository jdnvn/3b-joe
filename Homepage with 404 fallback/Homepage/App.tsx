import { useEffect, useState } from "react";

const FONTS =
  "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,900&family=Space+Mono:wght@400;700&display=swap";

function useFonts() {
  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = FONTS;
    document.head.appendChild(l);
    document.body.style.margin = "0";
  }, []);
}

const grain =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

function Aurora() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute -top-1/3 left-1/4 h-[60vw] w-[60vw] rounded-full bg-fuchsia-600/30 blur-[120px] animate-[drift_18s_ease-in-out_infinite]" />
      <div className="absolute top-1/3 -right-1/4 h-[55vw] w-[55vw] rounded-full bg-amber-400/20 blur-[120px] animate-[drift_22s_ease-in-out_infinite_reverse]" />
      <div className="absolute -bottom-1/4 left-1/3 h-[50vw] w-[50vw] rounded-full bg-indigo-500/30 blur-[120px] animate-[drift_26s_ease-in-out_infinite]" />
      <div
        className="absolute inset-0 opacity-[0.06] mix-blend-overlay"
        style={{ backgroundImage: grain }}
      />
    </div>
  );
}

function Home() {
  return (
    <main className="relative z-10 flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <span className="mb-8 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs uppercase tracking-[0.35em] text-amber-200/80 backdrop-blur"
        style={{ fontFamily: "'Space Mono', monospace" }}>
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        online
      </span>

      <h1
        className="max-w-4xl text-6xl font-black leading-[0.95] tracking-tight text-white sm:text-8xl"
        style={{ fontFamily: "'Fraunces', serif" }}
      >
        Welcome to
        <span className="block bg-gradient-to-r from-amber-200 via-fuchsia-300 to-indigo-200 bg-clip-text text-transparent italic">
          the space
        </span>
      </h1>

      <p className="mt-8 max-w-xl text-lg leading-relaxed text-white/60">
        A quiet little corner of the internet. Whatever you came here to build,
        this is where it begins.
      </p>

      <div className="mt-12 flex flex-wrap items-center justify-center gap-3"
        style={{ fontFamily: "'Space Mono', monospace" }}>
        {["make", "ship", "repeat"].map((w, i) => (
          <span
            key={w}
            className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-white/70 backdrop-blur transition hover:border-amber-200/40 hover:text-amber-100"
            style={{ animation: `rise 0.8s ${0.2 + i * 0.12}s both` }}
          >
            {w}
          </span>
        ))}
      </div>

      <footer className="absolute bottom-8 text-xs tracking-[0.3em] text-white/30"
        style={{ fontFamily: "'Space Mono', monospace" }}>
        EST. {new Date().getFullYear()}
      </footer>
    </main>
  );
}

function NotFound({ path }: { path: string }) {
  return (
    <main className="relative z-10 flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="relative mb-4 select-none">
        <span
          className="text-[9rem] font-black leading-none text-white sm:text-[12rem]"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          4
        </span>
        <span
          className="inline-block text-[9rem] font-black leading-none text-amber-300 sm:text-[12rem] animate-[float_4s_ease-in-out_infinite]"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          0
        </span>
        <span
          className="text-[9rem] font-black leading-none text-white sm:text-[12rem]"
          style={{ fontFamily: "'Fraunces', serif" }}
        >
          4
        </span>
        {/* little face on the zero */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[58%] animate-[float_4s_ease-in-out_infinite]">
          <div className="flex items-center gap-5">
            <div className="h-3 w-3 rounded-full bg-stone-900" />
            <div className="h-3 w-3 rounded-full bg-stone-900" />
          </div>
          <div className="mx-auto mt-3 h-2.5 w-5 rounded-b-full border-b-[3px] border-stone-900" />
        </div>
      </div>

      <p
        className="text-2xl font-semibold text-white"
        style={{ fontFamily: "'Fraunces', serif" }}
      >
        This page wandered off.
      </p>
      <p className="mt-3 max-w-md text-white/55">
        We looked everywhere, but{" "}
        <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200"
          style={{ fontFamily: "'Space Mono', monospace" }}>
          {path}
        </code>{" "}
        isn't a place that exists here.
      </p>

      <a
        href="/"
        className="mt-10 rounded-full bg-amber-300 px-7 py-3 text-sm font-bold text-stone-900 shadow-lg shadow-amber-300/20 transition hover:scale-105 hover:bg-amber-200"
        style={{ fontFamily: "'Space Mono', monospace" }}
      >
        ← take me home
      </a>
    </main>
  );
}

export default function App() {
  useFonts();
  const [path] = useState(() => window.location.pathname);
  const isHome = path === "/" || path === "";

  return (
    <div className="relative min-h-screen overflow-hidden bg-stone-950">
      <style>{`
        @keyframes drift {
          0%,100% { transform: translate(0,0) scale(1); }
          50% { transform: translate(4%, 6%) scale(1.1); }
        }
        @keyframes float {
          0%,100% { transform: translateY(0); }
          50% { transform: translateY(-14px); }
        }
        @keyframes rise {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
      <Aurora />
      {isHome ? <Home /> : <NotFound path={path} />}
    </div>
  );
}
