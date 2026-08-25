import { useEffect, useRef, useState } from "react";
import { blip, drone, noise, sweep } from "../sound";
import { haptic, motion, onShake } from "../motion";
import { Hint } from "../ui";

const BUBBLES = Array.from({ length: 26 }, (_, i) => ({
  left: 6 + ((i * 37) % 88),
  size: 3 + ((i * 13) % 7),
  delay: (i % 10) * 0.45,
  duration: 2.2 + ((i * 7) % 18) / 10,
}));

/** Degrees of tip toward your face before the glass reaches your lips. */
const SIP_PITCH = 28;

export default function Beer() {
  const [level, setLevel] = useState(100);
  const [drinking, setDrinking] = useState(false);
  const glassRef = useRef<HTMLDivElement>(null);
  const liquidRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const glug = useRef<ReturnType<typeof drone> | null>(null);
  const burped = useRef(false);
  const holding = useRef(false);
  const levelRef = useRef(100);
  const pointerTilt = useRef(0);

  levelRef.current = level;

  // The glass follows the phone; the beer inside stays level with the room.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerTilt.current = (e.clientX / window.innerWidth - 0.5) * 44;
    };
    window.addEventListener("pointermove", onMove);

    let raf = 0;
    let shown = 0;
    let pouring = false;
    const tick = () => {
      const sensor = motion.status === "live";
      const target = sensor ? Math.max(-70, Math.min(70, motion.roll)) : pointerTilt.current;
      shown += (target - shown) * 0.2;

      const tip = sensor ? motion.pitch - 90 : 0;
      const wantsPour = (sensor ? tip > SIP_PITCH : holding.current) && levelRef.current > 0;
      if (wantsPour !== pouring) {
        pouring = wantsPour;
        setDrinking(wantsPour);
      }

      if (glassRef.current) glassRef.current.style.transform = `rotate(${shown * 0.5}deg)`;
      // Counter-rotate the beer so its surface keeps pointing at the floor.
      if (surfaceRef.current) surfaceRef.current.style.transform = `rotate(${-shown * 0.5}deg)`;
      if (liquidRef.current) {
        const slosh = sensor ? Math.max(-9, Math.min(9, -motion.ax * 2.6)) : 0;
        liquidRef.current.style.transform = `translateX(${slosh}px)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  useEffect(() => {
    if (!drinking) {
      glug.current?.stop();
      glug.current = null;
      return;
    }
    glug.current = drone(70, "triangle");
    glug.current.volume = 0.05;
    const t = setInterval(() => {
      setLevel((l) => {
        const next = Math.max(0, l - 1.6);
        if (next > 0) {
          noise(0.06, 380 + Math.random() * 260, 3, 0.12);
          haptic(6);
        }
        return next;
      });
    }, 60);
    return () => {
      clearInterval(t);
      glug.current?.stop();
      glug.current = null;
    };
  }, [drinking]);

  useEffect(() => {
    if (level <= 0 && !burped.current) {
      burped.current = true;
      setDrinking(false);
      sweep(180, 60, 0.55, "sawtooth", 0.2);
      setTimeout(() => noise(0.3, 200, 1, 0.18), 120);
      haptic([40, 60, 140]);
    }
  }, [level]);

  function refill() {
    burped.current = false;
    setLevel(100);
    blip(880, 0.1, "sine", 0.1);
    setTimeout(() => noise(0.5, 700, 0.8, 0.16), 60);
    haptic([10, 30, 10]);
  }

  // Shake an empty glass and the barman brings another.
  useEffect(
    () =>
      onShake(() => {
        if (levelRef.current <= 0) refill();
      }, 24),
    [],
  );

  return (
    <div className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-[linear-gradient(#2a1d06,#0b0803)]">
      <div className="absolute inset-0 opacity-20 [background:repeating-linear-gradient(115deg,transparent_0_18px,rgba(255,255,255,.06)_18px_20px)]" />

      <div
        ref={glassRef}
        className="relative h-[420px] w-[220px] overflow-hidden rounded-b-[26px] rounded-t-[8px] border-[3px] border-white/25 bg-white/5 shadow-[inset_0_0_40px_rgba(255,255,255,.12)] backdrop-blur"
      >
        <div
          ref={liquidRef}
          className="absolute bottom-0 left-0 right-0 transition-[height] duration-100"
          style={{ height: `${level}%` }}
        >
          <div ref={surfaceRef} className="absolute inset-x-[-45%] bottom-0 top-0 origin-bottom">
            <div className="absolute inset-x-0 bottom-0 top-0 bg-[linear-gradient(#f0b429,#c47f0b)]" />
            {level > 1 && (
              <div className="absolute inset-x-0 -top-4 h-8 rounded-[50%] bg-[radial-gradient(circle_at_30%_30%,#fffdf3,#f3e6c4)] shadow-[0_2px_6px_rgba(0,0,0,.2)]" />
            )}
            {BUBBLES.map((b, i) => (
              <span
                key={i}
                className="bubble absolute bottom-2 rounded-full bg-white/60"
                style={{
                  left: `${b.left}%`,
                  width: b.size,
                  height: b.size,
                  animationDelay: `${b.delay}s`,
                  animationDuration: `${b.duration}s`,
                }}
              />
            ))}
          </div>
        </div>

        <div className="absolute inset-y-0 left-3 w-4 rounded-full bg-white/25 blur-[2px]" />
        <div className="absolute inset-y-6 right-4 w-2 rounded-full bg-white/15 blur-[1px]" />
        {level <= 0 && (
          <div className="absolute inset-0 flex items-center justify-center text-xs font-semibold uppercase tracking-[0.3em] text-white/50">
            empty
          </div>
        )}
      </div>

      <div className="mt-6 flex items-center gap-3">
        <button
          onPointerDown={() => {
            holding.current = true;
          }}
          onPointerUp={() => {
            holding.current = false;
          }}
          onPointerLeave={() => {
            holding.current = false;
          }}
          disabled={level <= 0}
          className="rounded-full bg-amber-400 px-7 py-2.5 text-sm font-bold text-amber-950 shadow disabled:opacity-30 active:scale-95"
        >
          Hold to drink
        </button>
        <button
          onClick={refill}
          className="rounded-full border border-white/25 px-5 py-2.5 text-sm font-semibold text-white/85 active:scale-95"
        >
          Refill
        </button>
      </div>

      <p className="mt-3 text-[11px] font-semibold text-amber-200/70">
        {Math.round(level)}% remaining{drinking ? " · glug glug" : ""}
      </p>
      <div className="mt-1">
        <Hint
          motionText="Tip the phone back toward your face like a real pint — the beer stays level with the room and drains. Shake the empty glass for another."
          touchText="Hold the button to drink; move the pointer to tilt the glass."
        />
      </div>
    </div>
  );
}
