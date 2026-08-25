import { useEffect, useRef, useState } from "react";
import { drone, noise, sweep } from "../sound";

const COLORS = [
  { id: "blue", label: "Blue", core: "#dff2ff", glow: "#3da5ff" },
  { id: "green", label: "Green", core: "#e6ffe8", glow: "#42e06a" },
  { id: "red", label: "Red", core: "#ffe3e3", glow: "#ff3b3b" },
  { id: "purple", label: "Purple", core: "#f3e6ff", glow: "#a855f7" },
];

export default function Saber() {
  const [on, setOn] = useState(false);
  const [color, setColor] = useState(COLORS[0]);
  const [angle, setAngle] = useState(0);
  const hum = useRef<ReturnType<typeof drone> | null>(null);
  const last = useRef({ x: 0, y: 0, t: 0 });
  const swingCooldown = useRef(0);

  useEffect(() => {
    if (!on) {
      hum.current?.stop();
      hum.current = null;
      return;
    }
    sweep(120, 320, 0.5, "sawtooth", 0.12);
    hum.current = drone(96, "sawtooth");
    hum.current.volume = 0.045;
    return () => {
      hum.current?.stop();
      hum.current = null;
    };
  }, [on]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - last.current.t);
      const speed = Math.hypot(e.clientX - last.current.x, e.clientY - last.current.y) / dt;
      last.current = { x: e.clientX, y: e.clientY, t: now };
      setAngle(Math.max(-38, Math.min(38, (e.clientX / window.innerWidth - 0.5) * 76)));
      if (on && hum.current) {
        hum.current.volume = Math.min(0.12, 0.045 + speed * 0.05);
        hum.current.pitch = 96 + Math.min(90, speed * 70);
        if (speed > 1.6 && now > swingCooldown.current) {
          swingCooldown.current = now + 260;
          noise(0.3, 420, 0.9, 0.16);
          sweep(900, 200, 0.28, "sawtooth", 0.09);
        }
      }
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [on]);

  return (
    <div className="relative flex h-full flex-col items-center justify-end overflow-hidden bg-[radial-gradient(circle_at_50%_120%,#181030,#000)] pb-6">
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: on ? 0.35 : 0,
          background: `radial-gradient(circle at 50% 45%, ${color.glow}, transparent 62%)`,
        }}
      />

      <div className="relative flex flex-1 items-end justify-center" style={{ transform: `rotate(${angle * 0.35}deg)`, transformOrigin: "bottom center" }}>
        <div className="relative flex flex-col items-center">
          <div
            className="w-[22px] rounded-full transition-[height,opacity] duration-500 ease-out"
            style={{
              height: on ? 470 : 0,
              opacity: on ? 1 : 0,
              background: `linear-gradient(to top, ${color.glow}, ${color.core} 12%, ${color.core} 88%, ${color.glow})`,
              boxShadow: `0 0 14px ${color.glow}, 0 0 40px ${color.glow}, 0 0 90px ${color.glow}`,
            }}
          />
          {/* Hilt */}
          <div className="mt-[-2px] h-[132px] w-[38px] rounded-[6px] bg-[linear-gradient(100deg,#5a5f66,#c9ced6_38%,#3f4348_72%,#9aa0a8)] shadow-[0_10px_26px_rgba(0,0,0,.7)]">
            <div className="mx-auto mt-3 h-2 w-full bg-black/40" />
            <div className="mx-auto mt-2 h-[6px] w-3 rounded bg-rose-500/80 shadow-[0_0_8px_#f43f5e]" />
            <div className="mx-auto mt-4 space-y-[3px]">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-[3px] w-full bg-black/30" />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 flex gap-2">
        {COLORS.map((c) => (
          <button
            key={c.id}
            onClick={() => setColor(c)}
            aria-label={c.label}
            className={`h-8 w-8 rounded-full border-2 transition ${color.id === c.id ? "border-white scale-110" : "border-white/25"}`}
            style={{ background: c.glow, boxShadow: `0 0 12px ${c.glow}` }}
          />
        ))}
      </div>
      <button
        onClick={() => {
          if (on) sweep(300, 80, 0.45, "sawtooth", 0.12);
          setOn((v) => !v);
        }}
        className="mt-4 rounded-full border border-white/25 bg-white/10 px-8 py-2.5 text-sm font-semibold text-white/90 backdrop-blur active:scale-95"
      >
        {on ? "Retract" : "Ignite"}
      </button>
      <p className="mt-3 px-10 text-center text-[10px] text-white/40">
        Swing the pointer fast for the whoosh. Yes, everyone can hear it.
      </p>
    </div>
  );
}
