import { useEffect, useRef, useState } from "react";
import { drone, noise } from "../sound";
import { haptic, motion, onShake } from "../motion";
import { canListen, listenForBreath, type Breath } from "../breath";
import { Hint } from "../ui";

export default function Zippo() {
  const [open, setOpen] = useState(false);
  const [lit, setLit] = useState(false);
  const [mic, setMic] = useState<"off" | "asking" | "on" | "denied">("off");
  const [blowing, setBlowing] = useState(0);
  const hiss = useRef<ReturnType<typeof drone> | null>(null);
  const flameRef = useRef<HTMLDivElement>(null);
  const lastX = useRef(0);
  const pointerLean = useRef(0);
  const breath = useRef<Breath | null>(null);
  const blowRef = useRef(0);
  const litRef = useRef(false);

  litRef.current = lit;

  useEffect(() => {
    if (lit) {
      hiss.current = drone(90, "triangle");
      hiss.current.volume = 0.02;
      haptic([8, 40, 14]);
    } else {
      hiss.current?.stop();
      hiss.current = null;
    }
    return () => {
      hiss.current?.stop();
      hiss.current = null;
    };
  }, [lit]);

  // A real flame leans away from movement, so lean comes from tilt plus sideways
  // acceleration, and falls back to pointer velocity when there are no sensors.
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - lastX.current;
      lastX.current = e.clientX;
      pointerLean.current = Math.max(-30, Math.min(30, pointerLean.current * 0.7 + dx * 0.6));
    };
    window.addEventListener("pointermove", onMove);

    let raf = 0;
    let lean = 0;
    let flutter = 0;
    const tick = () => {
      const sensor = motion.status === "live";
      const target = sensor ? motion.roll * 0.55 - motion.ax * 3.4 : pointerLean.current;
      lean += (Math.max(-34, Math.min(34, target)) - lean) * 0.18;
      pointerLean.current *= 0.9;
      const turbulence = sensor ? Math.min(1, motion.energy * 2.4) : Math.min(1, Math.abs(lean) / 34);
      flutter += 0.35 + turbulence * 0.9;

      const el = flameRef.current;
      if (el) {
        const puff = 1 - Math.min(0.85, blowRef.current * 0.85);
        el.style.transform = `translateX(-50%) rotate(${lean + Math.sin(flutter) * (2 + turbulence * 7)}deg)`;
        el.style.opacity = String(Math.max(0.15, (1 - turbulence * 0.45) * puff));
        el.style.height = `${Math.max(24, (112 - turbulence * 38) * puff)}px`;
      }
      if (hiss.current) hiss.current.volume = 0.02 + turbulence * 0.05;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  // A hard flick of the wrist snaps the lid open, then sparks it.
  useEffect(
    () =>
      onShake(() => {
        if (litRef.current) {
          setLit(false);
          noise(0.1, 480, 2, 0.22);
          haptic(30);
          return;
        }
        if (!open) {
          setOpen(true);
          noise(0.09, 2600, 6, 0.3);
          haptic(18);
        } else {
          noise(0.22, 1200, 1.2, 0.35);
          setLit(true);
        }
      }, 20),
    [open],
  );

  useEffect(() => {
    if (mic !== "on") return;
    let raf = 0;
    let held = 0;
    const tick = () => {
      const level = breath.current?.level() ?? 0;
      blowRef.current = blowRef.current * 0.7 + level * 0.3;
      setBlowing(blowRef.current);
      if (blowRef.current > 0.32 && litRef.current) {
        held += 1;
        if (held > 8) {
          held = 0;
          setLit(false);
          noise(0.18, 420, 1.2, 0.24);
          haptic(24);
        }
      } else {
        held = 0;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mic]);

  useEffect(() => () => breath.current?.stop(), []);

  async function toggleMic() {
    if (mic === "on") {
      breath.current?.stop();
      breath.current = null;
      blowRef.current = 0;
      setBlowing(0);
      setMic("off");
      return;
    }
    setMic("asking");
    try {
      breath.current = await listenForBreath();
      setMic("on");
    } catch {
      setMic("denied");
    }
  }

  function flick() {
    haptic(12);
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
          style={{
            background: "radial-gradient(circle at 50% 42%, rgba(255,170,60,.28), transparent 55%)",
            opacity: 1 - Math.min(0.7, blowing * 0.7),
          }}
        />
      )}

      <div className="relative">
        {lit && (
          <div
            ref={flameRef}
            className="absolute left-1/2 flex flex-col items-center"
            style={{
              bottom: "calc(100% - 26px)",
              height: 112,
              transform: "translateX(-50%)",
              transformOrigin: "bottom center",
            }}
          >
            <div className="flame h-full w-[46px] rounded-[50%_50%_45%_45%/70%_70%_30%_30%] bg-[radial-gradient(ellipse_at_50%_85%,#fff6c4_0%,#ffd24a_28%,#ff8a1f_58%,rgba(255,90,0,.15)_88%,transparent_100%)] blur-[1px]" />
            <div className="flame absolute bottom-0 h-[42%] w-[18px] rounded-[50%] bg-[radial-gradient(ellipse_at_50%_80%,#cfe8ff,#6fb7ff_45%,transparent_75%)] opacity-80" />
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

      <div className="mt-10 flex items-center gap-2">
        <button
          onClick={flick}
          className="rounded-full border border-white/20 bg-white/10 px-7 py-2.5 text-sm font-semibold text-white/90 backdrop-blur active:scale-95"
        >
          {!open ? "Flick open" : lit ? "Snuff it" : "Spark it"}
        </button>
        {canListen && (
          <button
            onClick={toggleMic}
            className={`rounded-full border px-4 py-2.5 text-sm font-semibold backdrop-blur active:scale-95 ${
              mic === "on"
                ? "border-amber-300/60 bg-amber-300/20 text-amber-100"
                : "border-white/20 text-white/70"
            }`}
          >
            {mic === "asking" ? "…" : mic === "denied" ? "Mic blocked" : mic === "on" ? "Listening" : "Blow it out"}
          </button>
        )}
      </div>

      {mic === "on" && (
        <div className="mt-3 h-1 w-32 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full bg-amber-300 transition-[width] duration-75"
            style={{ width: `${Math.min(100, blowing * 220)}%` }}
          />
        </div>
      )}

      <div className="mt-3">
        <Hint
          motionText="Flick your wrist to snap the lid open and spark it. Tilt to lean the flame, shake hard to snuff it."
          touchText="Tap to open and spark it. Wave the pointer across the screen to lean the flame."
        />
      </div>
    </div>
  );
}
