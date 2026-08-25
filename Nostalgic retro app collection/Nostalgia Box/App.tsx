import { useEffect, useState } from "react";
import DoodleJump from "./apps/DoodleJump";
import Zippo from "./apps/Zippo";
import Beer from "./apps/Beer";
import BubbleWrap from "./apps/BubbleWrap";
import PaperToss from "./apps/PaperToss";
import Saber from "./apps/Saber";
import Fingerprint from "./apps/Fingerprint";
import { haptic, motion } from "./motion";
import { MotionChip, MotionGate, useAutoMotion } from "./ui";
import type { ComponentType } from "react";

type Entry = {
  id: string;
  name: string;
  tagline: string;
  icon: string;
  bg: string;
  Component: ComponentType;
};

const APPS: Entry[] = [
  { id: "doodle", name: "Doodle Hop", tagline: "Tilt to steer.", icon: "🟢", bg: "linear-gradient(#f7f3e3,#e6dfc0)", Component: DoodleJump },
  { id: "zippo", name: "Lighter", tagline: "Flick. Sway. Blow.", icon: "🔥", bg: "linear-gradient(#3b3b3b,#111)", Component: Zippo },
  { id: "beer", name: "iPint", tagline: "Tip it to your lips.", icon: "🍺", bg: "linear-gradient(#f6c445,#c98a10)", Component: Beer },
  { id: "bubble", name: "Bubble Wrap", tagline: "Buzzing pops.", icon: "🫧", bg: "linear-gradient(#cfe6f7,#8fbcd8)", Component: BubbleWrap },
  { id: "toss", name: "Paper Toss", tagline: "Mind the fan.", icon: "🗑️", bg: "linear-gradient(#6b7f96,#33455c)", Component: PaperToss },
  { id: "saber", name: "Force Blade", tagline: "Swing the phone.", icon: "⚔️", bg: "linear-gradient(#1b1030,#000)", Component: Saber },
  { id: "print", name: "Print Scan", tagline: "Press harder.", icon: "🫆", bg: "linear-gradient(#123,#023)", Component: Fingerprint },
];

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(t);
  }, []);
  return <span>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>;
}

function StatusBar({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between px-4 py-1.5 text-[11px] font-semibold text-white/90 bg-black/35 backdrop-blur-sm">
      <span className="w-24 tracking-tight">••••• Nostalgia</span>
      <span className="truncate">{title}</span>
      <span className="flex w-24 items-center justify-end gap-1.5">
        <Clock />
        <span className="inline-block h-2.5 w-5 rounded-[2px] border border-white/70 p-[1px]">
          <span className="block h-full w-3/4 rounded-[1px] bg-white/90" />
        </span>
      </span>
    </div>
  );
}

export default function App() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [gateDone, setGateDone] = useState(() => motion.status !== "prompt");
  const open = APPS.find((a) => a.id === openId) ?? null;

  useEffect(() => {
    document.title = open ? `${open.name} — Nostalgia Box` : "Nostalgia Box";
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-full items-center justify-center bg-[radial-gradient(circle_at_30%_10%,#2a3a5c,#080c17)] p-0 sm:p-6">
      <div className="relative flex h-full w-full max-w-[420px] flex-col overflow-hidden bg-black shadow-[0_30px_80px_rgba(0,0,0,.8)] sm:h-[860px] sm:rounded-[38px] sm:border-[10px] sm:border-neutral-900">
        <StatusBar title={open ? open.name : "Home"} />

        <div className="relative flex-1 overflow-hidden">
          {!gateDone ? (
            <MotionGate onDone={() => setGateDone(true)} />
          ) : open ? (
            <div key={open.id} className="h-full animate-in fade-in zoom-in-95 duration-200">
              <open.Component />
            </div>
          ) : (
            <Home onOpen={setOpenId} onEnable={() => setGateDone(false)} />
          )}
        </div>

        <div className="flex items-center justify-center border-t border-white/10 bg-black/60 py-3">
          <button
            onClick={() => {
              haptic(12);
              setOpenId(null);
            }}
            aria-label="Home"
            className="h-11 w-11 rounded-full border-2 border-white/40 bg-neutral-800 transition active:scale-90"
          >
            <span className="mx-auto block h-3.5 w-3.5 rounded-[4px] border-2 border-white/60" />
          </button>
        </div>
      </div>
    </div>
  );
}

function Home({ onOpen, onEnable }: { onOpen: (id: string) => void; onEnable: () => void }) {
  const status = useAutoMotion();

  return (
    <div className="h-full overflow-y-auto bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%224%22 height=%224%22><path d=%22M0 0h1v1H0z%22 fill=%22%23ffffff11%22/></svg>')] bg-[length:4px_4px] bg-[#101a2e]">
      <div className="flex items-start justify-between px-5 pt-6 pb-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow">Nostalgia Box</h1>
          <p className="text-sm text-white/55">Seven apps you deleted in 2011.</p>
        </div>
        <div className="pt-1">
          <MotionChip onEnable={onEnable} />
        </div>
      </div>

      {(status === "silent" || status === "unsupported") && (
        <p className="mx-5 mb-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[10px] leading-relaxed text-white/50">
          This browser reports no accelerometer, so every app falls back to pointer and keyboard controls. Open
          it on a phone for tilt, swing and shake.
        </p>
      )}
      {status === "denied" && (
        <p className="mx-5 mb-3 rounded-xl border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-[10px] leading-relaxed text-amber-100/80">
          Motion access was refused. On iOS, re-enable it under Settings › Apps › Safari › Motion &amp;
          Orientation Access, then reload.
        </p>
      )}

      <div className="grid grid-cols-3 gap-x-3 gap-y-5 px-5 pb-10">
        {APPS.map((a) => (
          <button
            key={a.id}
            onClick={() => {
              haptic(10);
              onOpen(a.id);
            }}
            className="group flex flex-col items-center gap-1.5"
          >
            <span
              className="glossy relative flex h-[74px] w-[74px] items-center justify-center rounded-[17px] text-3xl shadow-[0_6px_14px_rgba(0,0,0,.55),inset_0_0_0_1px_rgba(255,255,255,.25)] transition group-active:scale-90"
              style={{ background: a.bg }}
            >
              <span className="relative z-10 drop-shadow-[0_1px_2px_rgba(0,0,0,.5)]">{a.icon}</span>
            </span>
            <span className="text-[11px] font-medium leading-tight text-white/90 drop-shadow">{a.name}</span>
            <span className="text-[9px] leading-tight text-white/40">{a.tagline}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
