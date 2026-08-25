import { useEffect, useRef, useState } from "react";
import { drone, noise } from "../sound";

export default function Zippo() {
  const [open, setOpen] = useState(false);
  const [lit, setLit] = useState(false);
  const [sway, setSway] = useState(0);
  const hiss = useRef<ReturnType<typeof drone> | null>(null);
  const lastX = useRef(0);

  useEffect(() => {
    if (lit) {
      hiss.current = drone(90, "triangle");
      hiss.current.volume = 0.02;
    } else {
      hiss.current?.stop();
      hiss.current = null;
    }
    return () => {
      hiss.current?.stop();
      hiss.current = null;
    };
  }, [lit]);

  // Blow the flame sideways in proportion to how fast the pointer moves.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - lastX.current;
      lastX.current = e.clientX;
      setSway((s) => Math.max(-26, Math.min(26, s * 0.7 + dx * 0.6)));
    };
    const decay = setInterval(() => setSway((s) => s * 0.85), 60);
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      clearInterval(decay);
    };
  }, []);

  function flick() {
    if (!open) {
      setOpen(true);
      noise(0.09, 2600, 6, 0.3);
      return;
    }
    if (!lit) {
      noise(0.22, 1200, 1.2, 0.35);
      setLit(true);
    } else {
      setLit(false);
      noise(0.08, 500, 2, 0.2);
    }
  }

  return (
    <div className="relative flex h-full flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_35%,#2b2b33,#050508)]">
      {lit && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(circle at 50% 42%, rgba(255,170,60,.28), transparent 55%)" }}
        />
      )}

      <div className="relative" style={{ transform: `rotate(${sway * 0.1}deg)` }}>
        {lit && (
          <div
            className="absolute left-1/2 flex flex-col items-center"
            style={{ bottom: "calc(100% - 26px)", transform: `translateX(-50%) rotate(${sway * 0.8}deg)`, transformOrigin: "bottom center" }}
          >
            <div className="flame h-[110px] w-[46px] rounded-[50%_50%_45%_45%/70%_70%_30%_30%] bg-[radial-gradient(ellipse_at_50%_85%,#fff6c4_0%,#ffd24a_28%,#ff8a1f_58%,rgba(255,90,0,.15)_88%,transparent_100%)] blur-[1px]" />
            <div className="flame absolute bottom-0 h-[48px] w-[18px] rounded-[50%] bg-[radial-gradient(ellipse_at_50%_80%,#cfe8ff,#6fb7ff_45%,transparent_75%)] opacity-80" />
          </div>
        )}

        {/* Lid */}
        <div
          className="mx-auto h-[62px] w-[124px] origin-bottom rounded-t-[10px] border border-white/10 bg-[linear-gradient(100deg,#8f8f97,#dfe1e6_35%,#6f6f78_70%,#b9bcc4)] shadow-[inset_0_2px_4px_rgba(255,255,255,.5)] transition-transform duration-300"
          style={{ transform: open ? "rotateX(-118deg) translateY(-6px)" : "rotateX(0deg)" }}
        />
        {/* Body */}
        <div className="relative -mt-[2px] h-[190px] w-[124px] rounded-b-[12px] rounded-t-[4px] border border-white/10 bg-[linear-gradient(100deg,#7e7e86,#d7d9de_35%,#63636c_70%,#aeb1b8)] shadow-[0_18px_40px_rgba(0,0,0,.6),inset_0_2px_6px_rgba(255,255,255,.45)]">
          <div className="absolute inset-x-4 top-6 border-t border-black/20" />
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-center text-[9px] font-semibold uppercase tracking-[0.2em] text-black/35">
            Zippy
            <div className="mt-1 text-[7px] tracking-widest">Bradford PA</div>
          </div>
        </div>
      </div>

      <button
        onClick={flick}
        className="mt-10 rounded-full border border-white/20 bg-white/10 px-7 py-2.5 text-sm font-semibold text-white/90 backdrop-blur active:scale-95"
      >
        {!open ? "Flick open" : lit ? "Snuff it" : "Spark it"}
      </button>
      <p className="mt-3 px-8 text-center text-[10px] leading-relaxed text-white/40">
        Wave the pointer across the screen to blow the flame. Hold it up during the slow songs.
      </p>
    </div>
  );
}
