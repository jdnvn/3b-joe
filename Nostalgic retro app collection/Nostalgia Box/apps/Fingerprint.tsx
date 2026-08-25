import { useEffect, useRef, useState } from "react";
import { blip, noise, sweep } from "../sound";

const VERDICTS = [
  "Access granted — welcome back, Agent.",
  "Identity confirmed: 94% probably human.",
  "Match found in the Nostalgia Archive.",
  "Mood detected: mildly nostalgic.",
  "Clearance level: Substitute Teacher.",
  "Access denied — you're holding it wrong.",
  "Alien DNA detected. Please remain calm.",
  "Result inconclusive. Try a different thumb.",
];

type Phase = "idle" | "scanning" | "done";

export default function Fingerprint() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [verdict, setVerdict] = useState("");
  const timer = useRef<number | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function begin() {
    if (phase === "scanning") return;
    setPhase("scanning");
    setProgress(0);
    setVerdict("");
    blip(440, 0.08, "sine", 0.1);
    timer.current = window.setInterval(() => {
      setProgress((p) => {
        const next = p + 4;
        if (next % 12 === 0) blip(1200, 0.03, "sine", 0.05);
        if (next >= 100) {
          if (timer.current) clearInterval(timer.current);
          const v = VERDICTS[Math.floor(Math.random() * VERDICTS.length)];
          setVerdict(v);
          setPhase("done");
          if (v.includes("denied") || v.includes("Alien") || v.includes("inconclusive")) {
            sweep(400, 90, 0.5, "square", 0.12);
          } else {
            sweep(600, 1300, 0.25, "triangle", 0.09);
            setTimeout(() => blip(1600, 0.12, "sine", 0.08), 180);
          }
          return 100;
        }
        return next;
      });
    }, 45);
  }

  function end() {
    if (phase !== "scanning") return;
    if (timer.current) clearInterval(timer.current);
    noise(0.12, 300, 1.5, 0.14);
    setPhase("idle");
    setProgress(0);
  }

  return (
    <div className="relative flex h-full flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_30%,#062a33,#01080c)] font-mono">
      <div className="absolute inset-0 opacity-25 [background:repeating-linear-gradient(0deg,transparent_0_3px,rgba(0,255,200,.07)_3px_4px)]" />

      <div className="mb-6 text-center">
        <div className="text-[10px] uppercase tracking-[0.4em] text-cyan-300/70">biometric unit v1.0</div>
        <div className="mt-1 text-2xl font-bold text-cyan-100">Print Scan</div>
      </div>

      <div
        onPointerDown={begin}
        onPointerUp={end}
        onPointerLeave={end}
        className="relative h-[250px] w-[200px] overflow-hidden rounded-2xl border-2 border-cyan-400/40 bg-cyan-950/40 shadow-[0_0_40px_rgba(34,211,238,.25),inset_0_0_30px_rgba(34,211,238,.15)]"
      >
        <svg viewBox="0 0 100 125" className="h-full w-full" fill="none" stroke="rgba(103,232,249,.75)" strokeWidth="1.6">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <ellipse key={i} cx="50" cy="62" rx={8 + i * 6} ry={11 + i * 8} />
          ))}
          <path d="M50 40 v44" />
          <path d="M32 34 q18 -12 36 0" />
          <path d="M26 96 q24 14 48 0" />
        </svg>

        {phase === "scanning" && (
          <>
            <div className="scanline absolute left-0 right-0 h-[3px] bg-cyan-300 shadow-[0_0_16px_4px_rgba(34,211,238,.8)]" />
            <div className="absolute inset-0 bg-cyan-300/10" />
          </>
        )}

        <div className="absolute bottom-2 left-0 right-0 px-3">
          <div className="h-1.5 overflow-hidden rounded-full bg-cyan-900">
            <div className="h-full bg-cyan-300 transition-all duration-75" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      <div className="mt-6 h-16 px-8 text-center">
        {phase === "idle" && <p className="text-xs text-cyan-200/60">Press and hold your thumb on the pad.</p>}
        {phase === "scanning" && <p className="text-xs text-cyan-200/80">Scanning… {progress}%</p>}
        {phase === "done" && (
          <p className="animate-in fade-in text-sm font-semibold leading-snug text-cyan-100">{verdict}</p>
        )}
      </div>

      {phase === "done" && (
        <button
          onClick={() => {
            setPhase("idle");
            setProgress(0);
          }}
          className="rounded-full border border-cyan-400/40 px-6 py-2 text-xs font-semibold text-cyan-100 active:scale-95"
        >
          Scan again
        </button>
      )}
    </div>
  );
}
