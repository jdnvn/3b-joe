import { useEffect, useRef, useState } from "react";
import { noise, sweep } from "../sound";

const W = 380;
const H = 700;
const BIN = { x: W / 2, y: 250, w: 74, h: 92 };

type Ball = { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number };

export default function PaperToss() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem("toss-best") ?? 0));
  const [wind, setWind] = useState(() => Math.round((Math.random() * 2 - 1) * 10) / 10);
  const [flash, setFlash] = useState<"in" | "out" | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    canvas.width = W;
    canvas.height = H;

    let ball: Ball | null = null;
    let windNow = wind;
    let drag: { x: number; y: number; t: number } | null = null;
    let trail: { x: number; y: number }[] = [];
    let settled = true;

    const start = { x: W / 2, y: H - 90 };

    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };

    const onDown = (e: PointerEvent) => {
      if (!settled) return;
      const p = pos(e);
      drag = { ...p, t: performance.now() };
      trail = [p];
    };
    const onMove = (e: PointerEvent) => {
      if (!drag) return;
      trail.push(pos(e));
      if (trail.length > 8) trail.shift();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag) return;
      const p = pos(e);
      const dt = Math.max(60, performance.now() - drag.t);
      const dx = p.x - drag.x;
      const dy = p.y - drag.y;
      drag = null;
      trail = [];
      if (dy > -30) return; // needs an upward flick
      const power = Math.min(2.2, (-dy / dt) * 22 + 0.55);
      ball = {
        x: start.x,
        y: start.y,
        z: 0,
        vx: dx * 0.06,
        vy: -6.4 * power,
        vz: 7.2 * power,
        spin: dx * 0.004,
      };
      settled = false;
      noise(0.12, 1500, 2, 0.18);
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);

    let raf = 0;
    function frame() {
      if (ball) {
        ball.vy += 0.28;
        ball.vx += windNow * 0.06;
        ball.x += ball.vx;
        ball.y += ball.vy;
        ball.z += ball.vz;
        ball.vz *= 0.992;

        if (ball.z >= 100) {
          const hit = Math.abs(ball.x - BIN.x) < BIN.w / 2 - 6 && ball.y > BIN.y - 40 && ball.y < BIN.y + 70;
          if (hit) {
            noise(0.25, 260, 0.8, 0.3);
            sweep(700, 1500, 0.18, "triangle", 0.08);
            setFlash("in");
            setScore((s) => {
              const n = s + 1;
              setBest((b) => {
                const nb = Math.max(b, n);
                localStorage.setItem("toss-best", String(nb));
                return nb;
              });
              return n;
            });
          } else {
            noise(0.14, 900, 1.5, 0.16);
            setFlash("out");
            setMisses((m) => m + 1);
            setScore(0);
          }
          setTimeout(() => setFlash(null), 550);
          ball = null;
          settled = true;
          const w = Math.round((Math.random() * 2 - 1) * 10) / 10;
          windNow = w;
          setWind(w);
        }
      }
      draw();
      raf = requestAnimationFrame(frame);
    }

    function draw() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#7c8ea3");
      g.addColorStop(0.42, "#5d6e83");
      g.addColorStop(0.43, "#8b7455");
      g.addColorStop(1, "#5c4a34");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // office wall + floor detail
      ctx.fillStyle = "rgba(0,0,0,.12)";
      ctx.fillRect(0, 296, W, 4);
      ctx.fillStyle = "rgba(255,255,255,.05)";
      for (let i = 0; i < 6; i++) ctx.fillRect(0, 320 + i * 62, W, 2);

      // fan
      ctx.save();
      ctx.translate(46, 250);
      ctx.fillStyle = "#2f3742";
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#98a4b2";
      ctx.lineWidth = 2;
      const a = performance.now() / 60;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a + i * 1.57) * 20, Math.sin(a + i * 1.57) * 20);
        ctx.stroke();
      }
      ctx.restore();

      // bin
      ctx.fillStyle = "#2b3340";
      ctx.beginPath();
      ctx.moveTo(BIN.x - BIN.w / 2, BIN.y);
      ctx.lineTo(BIN.x + BIN.w / 2, BIN.y);
      ctx.lineTo(BIN.x + BIN.w / 2 - 10, BIN.y + BIN.h);
      ctx.lineTo(BIN.x - BIN.w / 2 + 10, BIN.y + BIN.h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#141a22";
      ctx.beginPath();
      ctx.ellipse(BIN.x, BIN.y, BIN.w / 2, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#5b6675";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(BIN.x, BIN.y, BIN.w / 2, 11, 0, 0, Math.PI * 2);
      ctx.stroke();

      const scale = ball ? 1 - ball.z / 145 : 1;
      const bx = ball ? ball.x : start.x;
      const by = ball ? ball.y : start.y;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ball ? ball.z * (ball.spin + 0.01) : 0);
      ctx.scale(scale, scale);
      const pg = ctx.createRadialGradient(-6, -8, 2, 0, 0, 26);
      pg.addColorStop(0, "#ffffff");
      pg.addColorStop(1, "#cfcabb");
      ctx.fillStyle = pg;
      ctx.beginPath();
      for (let i = 0; i < 11; i++) {
        const ang = (i / 11) * Math.PI * 2;
        const r = 22 + (i % 2 ? -4 : 3);
        ctx[i ? "lineTo" : "moveTo"](Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(120,115,100,.5)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
    };
    // Physics owns its own wind after each throw; the effect only needs the initial value.
  }, []);

  return (
    <div className="relative h-full">
      <canvas ref={canvasRef} className="h-full w-full touch-none" />
      <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-between px-4 text-[11px] font-bold text-white/90">
        <span>streak {score} · best {best}</span>
        <span>
          wind {wind < 0 ? "◀" : "▶"} {Math.abs(wind).toFixed(1)} · misses {misses}
        </span>
      </div>
      {flash && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className={`animate-in zoom-in text-4xl font-black uppercase drop-shadow ${
              flash === "in" ? "text-lime-300" : "text-rose-300"
            }`}
          >
            {flash === "in" ? "Swish!" : "Miss"}
          </span>
        </div>
      )}
      <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[10px] text-white/60">
        flick upward from the paper ball — the fan will fight you
      </p>
    </div>
  );
}
