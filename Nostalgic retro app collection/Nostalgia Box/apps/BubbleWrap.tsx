import { useState } from "react";
import { noise } from "../sound";

const COLS = 7;
const ROWS = 12;
const TOTAL = COLS * ROWS;

export default function BubbleWrap() {
  const [popped, setPopped] = useState<Set<number>>(new Set());
  const [total, setTotal] = useState(() => Number(localStorage.getItem("bubbles-popped") ?? 0));

  function pop(i: number) {
    if (popped.has(i)) return;
    noise(0.07, 700 + Math.random() * 900, 4, 0.32);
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
    if (auto) noise(0.4, 300, 0.7, 0.14);
  }

  return (
    <div className="flex h-full flex-col bg-[linear-gradient(#dceaf5,#a8c6dc)]">
      <div className="flex items-center justify-between px-4 py-2 text-[11px] font-semibold text-sky-950/70">
        <span>{popped.size} / {TOTAL} on this sheet</span>
        <button onClick={() => reset()} className="rounded-full bg-white/70 px-3 py-1 shadow active:scale-95">
          New sheet
        </button>
      </div>

      <div
        className="grid flex-1 content-center gap-1.5 px-3 pb-4"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0,1fr))` }}
        onPointerDown={(e) => {
          const el = (e.target as HTMLElement).closest("[data-i]");
          if (el) pop(Number(el.getAttribute("data-i")));
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1) return;
          const el = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-i]");
          if (el) pop(Number(el.getAttribute("data-i")));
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
                        "radial-gradient(circle at 34% 28%, #ffffff 0%, #eaf6ff 26%, #bcd9ee 66%, #93bcd8 100%)",
                      boxShadow: "0 2px 5px rgba(20,50,70,.28), inset 0 -2px 4px rgba(255,255,255,.7)",
                    }
              }
            />
          );
        })}
      </div>

      <p className="pb-3 text-center text-[10px] text-sky-950/50">
        Drag across to pop in a streak — {total.toLocaleString()} popped all time.
      </p>
    </div>
  );
}
