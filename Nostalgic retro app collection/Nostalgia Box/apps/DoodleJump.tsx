import { useEffect, useRef, useState } from "react";
import { blip, sweep } from "../sound";
import { haptic, motion, onShake } from "../motion";
import { Hint } from "../ui";

type Plat = { x: number; y: number; w: number; vx: number; type: "normal" | "moving" | "spring" };

const W = 380;
const H = 720;
const GRAV = 0.42;
const JUMP = -12.4;
const SPRING = -19;

export default function DoodleJump() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("doodle-best") ?? 0));
  const [dead, setDead] = useState(false);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    canvas.width = W;
    canvas.height = H;

    let px = W / 2;
    let py = H - 120;
    let vx = 0;
    let vy = JUMP;
    let facing = 1;
    let climbed = 0;
    let over = false;
    let tilt = 0;
    const keys = new Set<string>();

    const plats: Plat[] = [{ x: W / 2 - 35, y: H - 60, w: 70, vx: 0, type: "normal" }];
    for (let i = 1; i < 16; i++) plats.push(makePlat(H - 60 - i * 58));
    plats.sort((a, b) => a.y - b.y);

    function makePlat(y: number): Plat {
      const w = 70;
      const r = Math.random();
      const type: Plat["type"] = r > 0.88 ? "spring" : r > 0.68 ? "moving" : "normal";
      return { x: Math.random() * (W - w), y, w, vx: type === "moving" ? (Math.random() > 0.5 ? 1.6 : -1.6) : 0, type };
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.startsWith("Arrow")) e.preventDefault();
      keys.add(e.key);
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key);
    const onMove = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      tilt = ((clientX - rect.left) / rect.width - 0.5) * 2;
    };
    const onPointer = (e: PointerEvent) => onMove(e.clientX);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    canvas.addEventListener("pointermove", onPointer);
    canvas.addEventListener("pointerdown", onPointer);

    let raf = 0;
    let lastScore = 0;

    function frame() {
      // Physical tilt beats a dragged pointer, so it wins whenever sensors are live.
      const steer = motion.status === "live" ? motion.tiltX * 1.35 : tilt;
      let ax = Math.max(-1, Math.min(1, steer)) * 0.62;
      if (keys.has("ArrowLeft") || keys.has("a")) ax = -0.75;
      if (keys.has("ArrowRight") || keys.has("d")) ax = 0.75;
      vx = vx * 0.92 + ax;
      px += vx;
      if (px < -20) px = W + 20;
      if (px > W + 20) px = -20;
      if (Math.abs(vx) > 0.4) facing = vx > 0 ? 1 : -1;

      vy += GRAV;
      py += vy;

      for (const p of plats) {
        if (p.vx) {
          p.x += p.vx;
          if (p.x < 0 || p.x + p.w > W) p.vx *= -1;
        }
        if (vy > 0 && px + 14 > p.x && px - 14 < p.x + p.w && py >= p.y - 6 && py <= p.y + 14) {
          if (p.type === "spring") {
            vy = SPRING;
            sweep(320, 1400, 0.25, "square", 0.09);
            haptic([14, 30, 22]);
          } else {
            vy = JUMP;
            blip(660, 0.07, "square", 0.08);
            haptic(7);
          }
        }
      }

      // Scroll the world when the player climbs past the upper third.
      if (py < H * 0.36) {
        const dy = H * 0.36 - py;
        py = H * 0.36;
        climbed += dy;
        for (const p of plats) p.y += dy;
        // plats is sorted top-first, so fallen platforms are recycled off the end.
        while (plats.length && plats[plats.length - 1].y > H + 40) plats.pop();
        let top = plats.length ? plats[0].y : H - 60;
        while (top > -120) {
          top -= 46 + Math.random() * 46;
          plats.unshift(makePlat(top));
        }
      }

      const s = Math.floor(climbed / 10);
      if (s !== lastScore) {
        lastScore = s;
        setScore(s);
      }

      if (py > H + 40 && !over) {
        over = true;
        sweep(500, 60, 0.7, "sawtooth", 0.14);
        haptic([50, 60, 150]);
        setDead(true);
        setBest((b) => {
          const nb = Math.max(b, s);
          localStorage.setItem("doodle-best", String(nb));
          return nb;
        });
      }

      draw();
      if (!over) raf = requestAnimationFrame(frame);
    }

    function draw() {
      ctx.fillStyle = "#f8f4e4";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#e2dbbe";
      ctx.lineWidth = 1;
      for (let y = -(climbed % 40); y < H; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      for (const p of plats) {
        if (p.type === "spring") {
          ctx.fillStyle = "#9b9b9b";
          ctx.fillRect(p.x + p.w / 2 - 7, p.y - 9, 14, 9);
        }
        ctx.fillStyle = p.type === "moving" ? "#4a9be8" : "#63c353";
        roundRect(p.x, p.y, p.w, 12, 6);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.35)";
        roundRect(p.x + 3, p.y + 2, p.w - 6, 4, 2);
        ctx.fill();
      }

      // Doodler
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(facing, 1);
      ctx.fillStyle = "#7ed957";
      ctx.beginPath();
      ctx.ellipse(0, -16, 17, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#5cb63c";
      ctx.beginPath();
      ctx.ellipse(-4, -3, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(6, -22, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(7, -22, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#3f8f28";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, -8);
      ctx.lineTo(-24, vy < 0 ? -2 : 4);
      ctx.stroke();
      ctx.restore();
    }

    function roundRect(x: number, y: number, w: number, h: number, r: number) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("pointerdown", onPointer);
    };
  }, [runId]);

  // Shake to restart, so a splat never means reaching for the button.
  useEffect(() => {
    if (!dead) return;
    return onShake(() => {
      setDead(false);
      setScore(0);
      setRunId((n) => n + 1);
    }, 24);
  }, [dead]);

  return (
    <div className="relative h-full bg-[#f8f4e4]">
      <canvas ref={canvasRef} className="h-full w-full touch-none" style={{ imageRendering: "auto" }} />
      <div className="pointer-events-none absolute left-3 top-2 font-bold text-[#4a4632]">
        <div className="text-2xl leading-none">{score}</div>
        <div className="text-[10px] opacity-60">best {best}</div>
      </div>
      <div className="pointer-events-none absolute bottom-3 left-0 right-0">
        <Hint
          tone="text-[#4a4632]/60"
          motionText="Tilt the phone left and right to steer. Shake after a splat to jump again."
          touchText="Move the pointer left and right, or use the arrow keys."
        />
      </div>
      {dead && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 text-white">
          <div className="text-sm uppercase tracking-widest opacity-70">Splat</div>
          <div className="text-5xl font-bold">{score}</div>
          <div className="text-xs opacity-70">best {best}</div>
          <button
            onClick={() => {
              setDead(false);
              setScore(0);
              setRunId((n) => n + 1);
            }}
            className="mt-2 rounded-full bg-[#63c353] px-6 py-2 text-sm font-semibold shadow active:scale-95"
          >
            Jump again
          </button>
        </div>
      )}
    </div>
  );
}
