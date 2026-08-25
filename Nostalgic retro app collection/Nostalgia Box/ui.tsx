import { useEffect, useState } from "react";
import { canVibrate, enableMotion, motion, subscribe } from "./motion";
import { blip } from "./sound";

/** Auto-attaches sensors on platforms that don't gate them behind a prompt. */
export function useAutoMotion() {
  const [status, setStatus] = useState(motion.status);
  useEffect(() => {
    if (motion.status === "waiting") void enableMotion();
    return subscribe(() => setStatus(motion.status));
  }, []);
  return status;
}

/**
 * iOS only shows the motion prompt from inside a real tap handler, so the
 * whole collection sits behind one tap until sensors are granted or refused.
 */
export function MotionGate({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 bg-[radial-gradient(circle_at_50%_25%,#1d2b4a,#070b16)] px-8 text-center">
      <div className="text-5xl">📱</div>
      <div>
        <h2 className="text-xl font-bold text-white">Let it feel the phone</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/60">
          These apps tilt, sway and react to being shaken. Your browser needs one tap to hand over the
          accelerometer and gyroscope.
        </p>
      </div>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          blip(680, 0.08, "sine", 0.09);
          await enableMotion();
          onDone();
        }}
        className="rounded-full bg-white px-8 py-3 text-sm font-bold text-slate-900 shadow-lg active:scale-95 disabled:opacity-50"
      >
        {busy ? "Asking…" : "Enable motion"}
      </button>
      <button onClick={onDone} className="text-[11px] font-medium text-white/40 underline">
        Skip — use touch controls
      </button>
      <p className="text-[10px] leading-relaxed text-white/30">
        Nothing is recorded or sent anywhere. Sensor readings stay in this tab.
        {!canVibrate && " Haptics aren't available in this browser."}
      </p>
    </div>
  );
}

const LABELS: Record<string, string> = {
  live: "Motion on",
  waiting: "Waking sensors…",
  prompt: "Motion off",
  denied: "Motion blocked",
  silent: "No sensors",
  unsupported: "No sensors",
};

export function MotionChip({ onEnable }: { onEnable?: () => void }) {
  const status = useAutoMotion();
  const live = status === "live";
  const dot = live ? "bg-lime-400" : status === "waiting" ? "bg-amber-400" : "bg-white/30";
  const clickable = (status === "prompt" || status === "denied") && onEnable;
  return (
    <button
      onClick={clickable ? onEnable : undefined}
      disabled={!clickable}
      className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white/70 backdrop-blur disabled:opacity-100"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot} ${live ? "animate-pulse" : ""}`} />
      {LABELS[status] ?? status}
      {clickable ? <span className="text-white/40">· tap</span> : null}
    </button>
  );
}

/**
 * One line of instructions that changes with what the device can actually do,
 * so no app ever tells you to tilt a laptop.
 */
export function Hint({
  motionText,
  touchText,
  tone = "text-white/45",
}: {
  motionText: string;
  touchText: string;
  tone?: string;
}) {
  const status = useAutoMotion();
  return (
    <p className={`px-8 text-center text-[10px] leading-relaxed ${tone}`}>
      {status === "live" ? motionText : touchText}
    </p>
  );
}
