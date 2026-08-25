import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { noise } from "../sound";
import { canVibrate, haptic, motion, onShake } from "../motion";
import { Hint } from "../ui";

const COLS = 7;
const ROWS = 12;
const TOTAL = COLS * ROWS;

export default function BubbleWrap() {
  const [popped, setPopped] = useState<Set<number>>(new Set());
  const [total, setTotal] = useState(() => Number(localStorage.getItem("bubbles-popped") ?? 0));
  const sheetRef = useRef<HTMLDivElement>(null);
  const poppedRef = useRef(popped);

  poppedRef.current = popped;

  // The sheet catches the light as you tilt, like plastic held up to a window.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = sheetRef.current;
      if (el && motion.status === "live") {
        el.style.transform = `perspective(700px) rotateY(${motion.tiltX * 7}deg) rotateX(${-motion.tiltY * 5}deg)`;
        el.style.setProperty("--shine", `${50 + motion.tiltX * 40}%`);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Shaking a spent sheet snaps a fresh one out.
  useEffect(() => onShake(() => reset(), 24), []);

  function pop(i: number, force = 0.5) {
    if (poppedRef.current.has(i)) return;
    // Firmer presses give a fatter, lower pop and a longer buzz.
    noise(0.06 + force * 0.05, 1500 - force * 800 + Math.random() * 300, 4, 0.22 + force * 0.18);
    haptic(Math.round(9 + force * 22));
    setPopped((s) => {
      const next = new Set(s);
      next.add(i);
      if (next.size === TOTAL) setTimeout(() => reset(true), 500);
      return next;
    });
    setTotal((t) => {
      const n = t + 1;
      localStorage.setItem("bubbles-popped", String(n));
      return n;
    });
  }

  function reset(auto = false) {
    setPopped(new Set());
    if (auto) {
      noise(0.4, 300, 0.7, 0.14);
      haptic([20, 40, 20, 40, 40]);
    }
  }

  // Touch reports contact size, mice and pens report pressure — either becomes force.
  const forceOf = (e: ReactPointerEvent) => {
    if (e.pointerType === "touch") {
      const area = Math.max(e.width, e.height);
      return Math.max(0, Math.min(1, (area - 18) / 34));
    }
    return e.pressure > 0 && e.pressure < 1 ? e.pressure : 0.5;
  };

  return (
    <div className="flex h-full flex-col bg-[linear-gradient(#dceaf5,#a8c6dc)]">
      <div className="flex items-center justify-between px-4 py-2 text-[11px] font-semibold text-sky-950/70">
        <span>
          {popped.size} / {TOTAL} on this sheet
        </span>
        <button onClick={() => reset()} className="rounded-full bg-white/70 px-3 py-1 shadow active:scale-95">
          New sheet
        </button>
      </div>

      <div
        ref={sheetRef}
        className="grid flex-1 content-center gap-1.5 px-3 pb-4 transition-transform duration-100"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0,1fr))` }}
        onPointerDown={(e) => {
          const el = (e.target as HTMLElement).closest("[data-i]");
          if (el) pop(Number(el.getAttribute("data-i")), forceOf(e));
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-i]");
          if (el) pop(Number(el.getAttribute("data-i")), forceOf(e) * 0.7);
        }}
      >
        {Array.from({ length: TOTAL }, (_, i) => {
          const isPopped = popped.has(i);
          return (
            <button
              key={i}
              data-i={i}
              aria-label={isPopped ? "popped" : "pop"}
              className="relative aspect-square touch-none rounded-full transition-transform duration-100"
              style={
                isPopped
                  ? {
                      background: "radial-gradient(circle at 50% 55%, rgba(120,150,170,.5), rgba(160,190,210,.25))",
                      transform: "scale(.82)",
                      boxShadow: "inset 0 2px 4px rgba(0,0,0,.25)",
                    }
                  : {
                      background:
                        "radial-gradient(circle at var(--shine, 34%) 28%, #ffffff 0%, #eaf6ff 26%, #bcd9ee 66%, #93bcd8 100%)",
                      boxShadow: "0 2px 5px rgba(20,50,70,.28), inset 0 -2px 4px rgba(255,255,255,.7)",
                    }
              }
            />
          );
        })}
      </div>

      <p className="pb-1 text-center text-[10px] text-sky-950/50">{total.toLocaleString()} popped all time</p>
      <div className="pb-3">
        <Hint
          tone="text-sky-950/55"
          motionText={`Press harder for a fatter pop${canVibrate ? " and a longer buzz" : ""}. Shake the phone for a fresh sheet.`}
          touchText="Drag across the sheet to pop a whole streak at once."
        />
      </div>
    </div>
  );
}
