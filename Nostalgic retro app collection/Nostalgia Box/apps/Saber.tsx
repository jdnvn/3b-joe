import { useEffect, useRef, useState } from "react";
import { drone, noise, sweep } from "../sound";
import { haptic, motion } from "../motion";
import { Hint } from "../ui";

const COLORS = [
  { id: "blue", label: "Blue", core: "#dff2ff", glow: "#3da5ff" },
  { id: "green", label: "Green", core: "#e6ffe8", glow: "#42e06a" },
  { id: "red", label: "Red", core: "#ffe3e3", glow: "#ff3b3b" },
  { id: "purple", label: "Purple", core: "#f3e6ff", glow: "#a855f7" },
];

export default function Saber() {
  const [on, setOn] = useState(false);
  const [color, setColor] = useState(COLORS[0]);
  const [intensity, setIntensity] = useState(0);
  const hum = useRef<ReturnType<typeof drone> | null>(null);
  const bladeRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const pointerAngle = useRef(0);
  const pointerSpeed = useRef(0);
  const lastPointer = useRef({ x: 0, y: 0, t: 0 });
  const onRef = useRef(false);

  onRef.current = on;

  useEffect(() => {
    if (!on) {
      hum.current?.stop();
      hum.current = null;
      setIntensity(0);
      return;
    }
    sweep(120, 320, 0.5, "sawtooth", 0.12);
    hum.current = drone(96, "sawtooth");
    hum.current.volume = 0.045;
    haptic([16, 30, 70]);
    return () => {
      hum.current?.stop();
      hum.current = null;
    };
  }, [on]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const dt = Math.max(8, now - lastPointer.current.t);
      pointerSpeed.current = Math.hypot(e.clientX - lastPointer.current.x, e.clientY - lastPointer.current.y) / dt;
      lastPointer.current = { x: e.clientX, y: e.clientY, t: now };
      pointerAngle.current = Math.max(-38, Math.min(38, (e.clientX / window.innerWidth - 0.5) * 76));
    };
    window.addEventListener("pointermove", onMove);

    let raf = 0;
    let angle = 0;
    let swingUntil = 0;
    let clashUntil = 0;
    let shown = 0;
    let published = 0;

    const tick = () => {
      const sensor = motion.status === "live";
      const now = performance.now();

      // Gyroscope rotation rate is the real swing signal; pointer speed stands in
      // for it on desktop, scaled into the same deg/s range.
      const swingRate = sensor ? motion.spin : pointerSpeed.current * 420;
      const targetAngle = sensor ? Math.max(-60, Math.min(60, motion.roll)) : pointerAngle.current;
      angle += (targetAngle - angle) * 0.25;
      pointerSpeed.current *= 0.86;

      if (bladeRef.current) bladeRef.current.style.transform = `rotate(${angle * 0.55}deg)`;

      if (onRef.current) {
        const level = Math.min(1, swingRate / 420);
        shown = Math.max(level, shown * 0.94);
        if (hum.current) {
          hum.current.volume = 0.045 + shown * 0.085;
          hum.current.pitch = 96 + shown * 110;
        }
        if (glowRef.current) glowRef.current.style.opacity = String(0.3 + shown * 0.45);
        if (Math.abs(shown - published) > 0.04) {
          published = shown;
          setIntensity(shown);
        }
        if (swingRate > 190 && now > swingUntil) {
          swingUntil = now + 240;
          noise(0.3, 420 + level * 500, 0.9, 0.12 + level * 0.12);
          sweep(1100, 200, 0.28, "sawtooth", 0.08 + level * 0.06);
          haptic(Math.round(12 + level * 30));
        }
        // A sharp linear jolt reads as hitting something rather than swinging.
        if (sensor && motion.jolt > 26 && now > clashUntil) {
          clashUntil = now + 420;
          noise(0.22, 2400, 0.7, 0.3);
          sweep(2600, 300, 0.3, "square", 0.12);
          haptic([28, 40, 70]);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div className="relative flex h-full flex-col items-center justify-end overflow-hidden bg-[radial-gradient(circle_at_50%_120%,#181030,#000)] pb-6">
      <div
        ref={glowRef}
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: on ? 0.35 : 0,
          background: `radial-gradient(circle at 50% 45%, ${color.glow}, transparent 62%)`,
        }}
      />

      <div
        ref={bladeRef}
        className="relative flex flex-1 items-end justify-center"
        style={{ transformOrigin: "bottom center" }}
      >
        <div className="relative flex flex-col items-center">
          <div
            className="w-[22px] rounded-full transition-[height,opacity] duration-500 ease-out"
            style={{
              height: on ? 470 : 0,
              opacity: on ? 1 : 0,
              background: `linear-gradient(to top, ${color.glow}, ${color.core} 12%, ${color.core} 88%, ${color.glow})`,
              boxShadow: `0 0 14px ${color.glow}, 0 0 40px ${color.glow}, 0 0 ${Math.round(90 + intensity * 110)}px ${color.glow}`,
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
            onClick={() => {
              setColor(c);
              haptic(8);
            }}
            aria-label={c.label}
            className={`h-8 w-8 rounded-full border-2 transition ${
              color.id === c.id ? "border-white scale-110" : "border-white/25"
            }`}
            style={{ background: c.glow, boxShadow: `0 0 12px ${c.glow}` }}
          />
        ))}
      </div>

      <button
        onClick={() => {
          if (on) {
            sweep(300, 80, 0.45, "sawtooth", 0.12);
            haptic(40);
          }
          setOn((v) => !v);
        }}
        className="mt-4 rounded-full border border-white/25 bg-white/10 px-8 py-2.5 text-sm font-semibold text-white/90 backdrop-blur active:scale-95"
      >
        {on ? "Retract" : "Ignite"}
      </button>

      {on && (
        <div className="mt-3 h-1 w-28 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full transition-[width] duration-100"
            style={{ width: `${Math.round(intensity * 100)}%`, background: color.glow }}
          />
        </div>
      )}

      <div className="mt-3">
        <Hint
          motionText="Swing the phone — the gyroscope drives the whoosh, and a sharp stop cracks like a clash."
          touchText="Swing the pointer fast for the whoosh. Yes, everyone can hear it."
        />
      </div>
    </div>
  );
}
