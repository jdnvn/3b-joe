import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { blip, noise, sweep } from "../sound";
import { haptic, motion, onShake } from "../motion";
import { Hint } from "../ui";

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

type Phase = "idle" | "scanning" | "aborted" | "done";

export default function Fingerprint() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [press, setPress] = useState(0);
  const [verdict, setVerdict] = useState("");
  const [abortReason, setAbortReason] = useState("");
  const raf = useRef(0);
  const pressRef = useRef(0);
  const phaseRef = useRef<Phase>("idle");

  phaseRef.current = phase;

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  // Shake to wipe the result off the pad.
  useEffect(
    () =>
      onShake(() => {
        if (phaseRef.current === "done" || phaseRef.current === "aborted") {
          setPhase("idle");
          setProgress(0);
          blip(520, 0.06, "sine", 0.07);
        }
      }, 24),
    [],
  );

  function finish() {
    const v = VERDICTS[Math.floor(Math.random() * VERDICTS.length)];
    setVerdict(v);
    setPhase("done");
    if (v.includes("denied") || v.includes("Alien") || v.includes("inconclusive")) {
      sweep(400, 90, 0.5, "square", 0.12);
      haptic([60, 80, 60]);
    } else {
      sweep(600, 1300, 0.25, "triangle", 0.09);
      setTimeout(() => blip(1600, 0.12, "sine", 0.08), 180);
      haptic([20, 60, 20, 60, 90]);
    }
  }

  function abort(reason: string) {
    cancelAnimationFrame(raf.current);
    noise(0.12, 300, 1.5, 0.14);
    haptic(50);
    setAbortReason(reason);
    setPhase("aborted");
    setProgress(0);
  }

  function begin(force: number) {
    if (phase === "scanning") return;
    pressRef.current = force;
    setPress(force);
    setPhase("scanning");
    setProgress(0);
    setVerdict("");
    blip(440, 0.08, "sine", 0.1);
    haptic(12);

    let value = 0;
    let beeped = 0;
    const tick = () => {
      if (phaseRef.current !== "scanning") return;
      // A real scanner wants a firm, steady finger: press harder to read faster,
      // and waving the phone around ruins the capture.
      if (motion.status === "live" && motion.energy > 0.24) {
        abort("Movement detected — hold the phone still.");
        return;
      }
      value = Math.min(100, value + 0.55 + pressRef.current * 1.15);
      setProgress(Math.round(value));
      if (value - beeped > 12) {
        beeped = value;
        blip(1200, 0.03, "sine", 0.05);
        haptic(5);
      }
      if (value >= 100) {
        finish();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }

  function release() {
    if (phase !== "scanning") return;
    abort("Finger lifted before the read completed.");
  }

  // Touch reports contact size; a pen or precise mouse reports pressure.
  const forceOf = (e: ReactPointerEvent) => {
    if (e.pointerType === "touch") {
      const area = Math.max(e.width, e.height);
      return Math.max(0, Math.min(1, (area - 16) / 36));
    }
    return e.pressure > 0 && e.pressure < 1 ? e.pressure : 0.5;
  };

  return (
    <div className="relative flex h-full flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_30%,#062a33,#01080c)] font-mono">
      <div className="absolute inset-0 opacity-25 [background:repeating-linear-gradient(0deg,transparent_0_3px,rgba(0,255,200,.07)_3px_4px)]" />

      <div className="mb-6 text-center">
        <div className="text-[10px] uppercase tracking-[0.4em] text-cyan-300/70">biometric unit v2.0</div>
        <div className="mt-1 text-2xl font-bold text-cyan-100">Print Scan</div>
      </div>

      <div
        onPointerDown={(e) => begin(forceOf(e))}
        onPointerMove={(e) => {
          if (phase !== "scanning") return;
          const f = forceOf(e);
          pressRef.current = f;
          setPress(f);
        }}
        onPointerUp={release}
        onPointerLeave={release}
        className="relative h-[250px] w-[200px] touch-none overflow-hidden rounded-2xl border-2 border-cyan-400/40 bg-cyan-950/40 shadow-[0_0_40px_rgba(34,211,238,.25),inset_0_0_30px_rgba(34,211,238,.15)]"
        style={{ transform: `scale(${1 - press * 0.03})`, transition: "transform 80ms linear" }}
      >
        <svg
          viewBox="0 0 100 125"
          className="h-full w-full"
          fill="none"
          stroke={`rgba(103,232,249,${0.5 + press * 0.45})`}
          strokeWidth={1.6 + press * 0.9}
        >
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

      <div className="mt-5 h-20 px-8 text-center">
        {phase === "idle" && <p className="text-xs text-cyan-200/60">Press and hold your thumb on the pad.</p>}
        {phase === "scanning" && (
          <>
            <p className="text-xs text-cyan-200/80">Scanning… {progress}%</p>
            <p className="mt-1 text-[10px] text-cyan-300/50">
              contact {Math.round(press * 100)}% · {press > 0.6 ? "firm, good" : "press flatter to read faster"}
            </p>
          </>
        )}
        {phase === "aborted" && <p className="animate-in fade-in text-xs text-rose-300/90">{abortReason}</p>}
        {phase === "done" && (
          <p className="animate-in fade-in text-sm font-semibold leading-snug text-cyan-100">{verdict}</p>
        )}
      </div>

      {(phase === "done" || phase === "aborted") && (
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

      <div className="mt-4">
        <Hint
          tone="text-cyan-200/40"
          motionText="A flat thumb reads faster than a fingertip, and the scan aborts if you move the phone. Shake to clear the result."
          touchText="Press and hold. A stylus or pressure-capable pointer reads faster."
        />
      </div>
    </div>
  );
}
