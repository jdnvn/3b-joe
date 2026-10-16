import { useEffect, useRef, useState, useCallback } from "react";
import {
  D2R, R2D, Vec3, dot, cross, norm, gmstDeg, enuToEq, azAltToENU,
  orientationCamera, binColor, COLOR_BINS, buildCatalog, refractionRad, Catalog,
} from "./skymath";

interface View { az: number; alt: number; fov: number }
type ConsMode = "focus" | "all" | "off";

interface PickContext {
  fwd: Vec3; right: Vec3; up: Vec3; zenith: Vec3; scale: number; w: number; h: number;
}

const FIND_TARGETS: { label: string; cons: string }[] = [
  { label: "Big Dipper", cons: "UMa" },
  { label: "Orion", cons: "Ori" },
  { label: "Cassiopeia", cons: "Cas" },
  { label: "Scorpius", cons: "Sco" },
  { label: "Cygnus", cons: "Cyg" },
  { label: "Leo", cons: "Leo" },
  { label: "Taurus", cons: "Tau" },
  { label: "Gemini", cons: "Gem" },
  { label: "Lyra", cons: "Lyr" },
  { label: "Pegasus", cons: "Peg" },
  { label: "Canis Major", cons: "CMa" },
  { label: "Southern Cross", cons: "Cru" },
];

const wrap180 = (a: number) => ((a + 540) % 360) - 180;

// Pre-rendered star sprites, one per color bin: bright core + soft halo
function makeSprites(): HTMLCanvasElement[] {
  const sprites: HTMLCanvasElement[] = [];
  const S = 64, c = S / 2;
  for (let bin = 0; bin < COLOR_BINS; bin++) {
    const [r, g, b] = binColor(bin);
    const cv = document.createElement("canvas");
    cv.width = cv.height = S;
    const ctx = cv.getContext("2d")!;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, `rgba(${r},${g},${b},0.95)`);
    grad.addColorStop(0.35, `rgba(${r},${g},${b},0.35)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);
    sprites.push(cv);
  }
  return sprites;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View>({ az: 180, alt: 30, fov: 70 });
  const pickRef = useRef<PickContext | null>(null);
  const catalogRef = useRef<Catalog | null>(null);
  const locRef = useRef({ lat: 40.71, lon: -74.01 });
  const dirtyRef = useRef(true);
  const [locLabel, setLocLabel] = useState("locating…");
  const [arMode, setArMode] = useState(false);
  const arModeRef = useRef(false);
  const [consMode, setConsMode] = useState<ConsMode>("focus");
  const consModeRef = useRef<ConsMode>("focus");
  const [picked, setPicked] = useState<{ name: string; mag: number; x: number; y: number } | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [target, setTarget] = useState<{ label: string; cons: string } | null>(null);
  const targetRef = useRef<{ label: string; cons: string } | null>(null);
  const [hud, setHud] = useState({ az: 180, focus: "" });

  // Orientation state: raw gyro angles plus a slowly-fused compass offset
  const orientRef = useRef<{ a: number; b: number; g: number; abs: boolean } | null>(null);
  const compassRef = useRef<{ target: number | null; offset: number | null }>({ target: null, offset: null });
  const manualOffRef = useRef(0); // user drag calibration, degrees
  const hasAbsoluteRef = useRef(false);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocLabel("no location — showing New York's sky");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        locRef.current = { lat: p.coords.latitude, lon: p.coords.longitude };
        setLocLabel(`${p.coords.latitude.toFixed(2)}°, ${p.coords.longitude.toFixed(2)}°`);
        dirtyRef.current = true;
      },
      () => setLocLabel("location blocked — showing New York's sky"),
      { timeout: 8000 },
    );
  }, []);

  useEffect(() => {
    const onAbsolute = (e: DeviceOrientationEvent) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      hasAbsoluteRef.current = true;
      orientRef.current = { a: e.alpha, b: e.beta, g: e.gamma, abs: true };
    };
    const onRelative = (e: DeviceOrientationEvent) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      const heading = (e as any).webkitCompassHeading;
      if (typeof heading === "number") {
        // iOS: gyro alpha drives motion; the compass only steers a slow offset,
        // so tilting the phone (which swings raw compass readings) can't yank the view
        hasAbsoluteRef.current = true;
        compassRef.current.target = wrap180(360 - heading - e.alpha);
        orientRef.current = { a: e.alpha, b: e.beta, g: e.gamma, abs: false };
        return;
      }
      if (hasAbsoluteRef.current && !e.absolute) return;
      orientRef.current = { a: e.alpha, b: e.beta, g: e.gamma, abs: !!e.absolute };
    };
    window.addEventListener("deviceorientationabsolute", onAbsolute as any);
    window.addEventListener("deviceorientation", onRelative as any);
    return () => {
      window.removeEventListener("deviceorientationabsolute", onAbsolute as any);
      window.removeEventListener("deviceorientation", onRelative as any);
    };
  }, []);

  const enableAR = useCallback(async () => {
    const DOE = (window as any).DeviceOrientationEvent;
    if (DOE?.requestPermission && !arModeRef.current) {
      try {
        if ((await DOE.requestPermission()) !== "granted") return;
      } catch {
        return;
      }
    }
    arModeRef.current = !arModeRef.current;
    if (arModeRef.current) manualOffRef.current = 0;
    dirtyRef.current = true;
    setArMode(arModeRef.current);
  }, []);

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const catalog = buildCatalog();
    catalogRef.current = catalog;
    const sprites = makeSprites();
    const { starPos, starMag, starBin, starCount, named, linePos, lineRanges, cons } = catalog;
    const consById = new Map(cons.map((c) => [c.id, c]));
    let raf = 0;
    let lastDraw = 0;
    let lastHud = 0;
    let bgGrad: CanvasGradient | null = null;
    let bgH = 0;
    let smFwd: Vec3 | null = null;
    let smUp: Vec3 | null = null;
    let focusId = "";

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const needs = arModeRef.current || dirtyRef.current || !!targetRef.current || now - lastDraw > 500;
      if (!needs) return;
      dirtyRef.current = false;
      lastDraw = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        bgGrad = null;
      }

      const view = viewRef.current;
      let fwdE: Vec3, upE: Vec3;
      if (arModeRef.current && orientRef.current) {
        const o = orientRef.current;
        const comp = compassRef.current;
        let alpha = o.a;
        if (!o.abs) {
          if (comp.target != null) {
            if (comp.offset == null) comp.offset = comp.target;
            else comp.offset += wrap180(comp.target - comp.offset) * 0.02;
          }
          alpha += comp.offset ?? 0;
        }
        alpha += manualOffRef.current;
        const screenDeg = (screen.orientation?.angle ?? (window as any).orientation ?? 0) as number;
        const cam = orientationCamera(alpha, o.b, o.g, screenDeg);
        if (!smFwd || dot(smFwd, cam.fwd) < Math.cos(40 * D2R)) {
          smFwd = cam.fwd;
          smUp = cam.up;
        } else {
          const k = 0.25;
          smFwd = norm([
            smFwd[0] + (cam.fwd[0] - smFwd[0]) * k,
            smFwd[1] + (cam.fwd[1] - smFwd[1]) * k,
            smFwd[2] + (cam.fwd[2] - smFwd[2]) * k,
          ]);
          smUp = norm([
            smUp![0] + (cam.up[0] - smUp![0]) * k,
            smUp![1] + (cam.up[1] - smUp![1]) * k,
            smUp![2] + (cam.up[2] - smUp![2]) * k,
          ]);
        }
        fwdE = smFwd;
        upE = smUp!;
        view.az = ((Math.atan2(fwdE[0], fwdE[1]) * R2D) % 360 + 360) % 360;
        view.alt = Math.asin(Math.max(-1, Math.min(1, fwdE[2]))) * R2D;
      } else {
        smFwd = smUp = null;
        fwdE = azAltToENU(view.az, view.alt);
        const east = azAltToENU(view.az + 90, 0);
        upE = norm(cross(east, fwdE));
        if (upE[2] < 0 && Math.abs(view.alt) < 89) upE = [-upE[0], -upE[1], -upE[2]];
      }

      // Camera basis in the equatorial frame — stars stay fixed, camera rotates
      const { lat, lon } = locRef.current;
      const L = (gmstDeg(new Date()) + lon) * D2R;
      const sinPhi = Math.sin(lat * D2R), cosPhi = Math.cos(lat * D2R);
      const sinL = Math.sin(L), cosL = Math.cos(L);
      const fwd = enuToEq(fwdE, sinPhi, cosPhi, sinL, cosL);
      const up = enuToEq(upE, sinPhi, cosPhi, sinL, cosL);
      const right = norm(cross(fwd, up));
      const zenith = enuToEq([0, 0, 1], sinPhi, cosPhi, sinL, cosL);
      const scale = Math.min(w, h) / (2 * Math.tan((view.fov * D2R) / 2) * 0.9);
      const cx = w / 2, cy = h / 2;
      pickRef.current = { fwd, right, up, zenith, scale, w, h };

      const fx = fwd[0], fy = fwd[1], fz = fwd[2];
      const rx = right[0], ry = right[1], rz = right[2];
      const ux = up[0], uy = up[1], uz = up[2];
      const zx = zenith[0], zy = zenith[1], zz = zenith[2];

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!bgGrad || bgH !== h) {
        bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, "#03030f");
        bgGrad.addColorStop(0.65, "#070b1e");
        bgGrad.addColorStop(1, "#0d1226");
        bgH = h;
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Which constellation is the view centered on? (with hysteresis so it doesn't flicker)
      const mode = consModeRef.current;
      if (mode !== "off") {
        let bestId = "", bestDot = Math.cos(45 * D2R);
        for (const cn of cons) {
          const c = cn.v[0] * fx + cn.v[1] * fy + cn.v[2] * fz;
          if (c > bestDot) { bestDot = c; bestId = cn.id; }
        }
        if (bestId && bestId !== focusId) {
          const cur = consById.get(focusId);
          const curDot = cur ? cur.v[0] * fx + cur.v[1] * fy + cur.v[2] * fz : -1;
          if (bestDot > curDot + 0.015) focusId = bestId;
        } else if (!bestId) focusId = "";
      } else focusId = "";

      // Constellation lines
      const drawRange = (start: number, end: number) => {
        let pen = false;
        for (let i = start; i < end; i++) {
          const vx = linePos[i * 3];
          if (Number.isNaN(vx)) { pen = false; continue; }
          const vy = linePos[i * 3 + 1], vz = linePos[i * 3 + 2];
          const c = vx * fx + vy * fy + vz * fz;
          if (c < 0.05) { pen = false; continue; }
          const k = (2 / (1 + c)) * scale;
          const x = cx + k * (vx * rx + vy * ry + vz * rz);
          const y = cy - k * (vx * ux + vy * uy + vz * uz);
          if (pen) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
          pen = true;
        }
      };
      if (mode !== "off") {
        ctx.lineWidth = 1;
        ctx.strokeStyle = mode === "all" ? "rgba(120,160,255,0.30)" : "rgba(120,160,255,0.09)";
        ctx.beginPath();
        for (const r of lineRanges) if (r.id !== focusId) drawRange(r.start, r.end);
        ctx.stroke();
        if (focusId) {
          const r = lineRanges.find((lr) => lr.id === focusId);
          if (r) {
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = "rgba(165,205,255,0.92)";
            ctx.shadowColor = "rgba(120,170,255,0.8)";
            ctx.shadowBlur = 6;
            ctx.beginPath();
            drawRange(r.start, r.end);
            ctx.stroke();
            ctx.shadowBlur = 0;
          }
        }
      }

      // Stars (sorted by magnitude, so break out early once past the limit)
      const magLimit = view.fov > 60 ? 4.8 : view.fov > 35 ? 5.05 : 5.2;
      const sizeBoost = view.fov < 40 ? 1.3 : 1;
      const labels: { x: number; y: number; name: string }[] = [];
      let namedIdx = 0;
      for (let i = 0; i < starCount; i++) {
        const mag = starMag[i];
        if (mag > magLimit) break;
        let vx = starPos[i * 3], vy = starPos[i * 3 + 1], vz = starPos[i * 3 + 2];
        const altSin = vx * zx + vy * zy + vz * zz;
        if (altSin < -0.04) continue; // below horizon
        // Atmospheric refraction lifts stars near the horizon
        if (altSin < 0.26) {
          const alt = Math.asin(altSin);
          const refr = refractionRad(alt);
          if (refr > 0) {
            const cosAlt = Math.cos(alt) || 1e-6;
            const t = refr / cosAlt;
            vx += (zx - altSin * vx) * t;
            vy += (zy - altSin * vy) * t;
            vz += (zz - altSin * vz) * t;
            const il = 1 / Math.hypot(vx, vy, vz);
            vx *= il; vy *= il; vz *= il;
          }
        }
        const c = vx * fx + vy * fy + vz * fz;
        if (c < 0.05) continue;
        const k = (2 / (1 + c)) * scale;
        const x = cx + k * (vx * rx + vy * ry + vz * rz);
        if (x < -12 || x > w + 12) continue;
        const y = cy - k * (vx * ux + vy * uy + vz * uz);
        if (y < -12 || y > h + 12) continue;
        const r = Math.max(0.6, 3.6 - mag * 0.62) * sizeBoost;
        const d = r * 5.5;
        ctx.globalAlpha = Math.max(0.28, Math.min(1, 1.08 - mag * 0.155));
        ctx.drawImage(sprites[starBin[i]], x - d / 2, y - d / 2, d, d);
        while (namedIdx < named.length && named[namedIdx].idx < i) namedIdx++;
        if (
          namedIdx < named.length && named[namedIdx].idx === i && altSin > 0 &&
          (mag < 1.2 || view.fov < 45)
        ) {
          labels.push({ x: x + r + 5, y: y + 3, name: named[namedIdx].name });
        }
      }
      ctx.globalAlpha = 1;

      ctx.fillStyle = "rgba(200,215,255,0.75)";
      ctx.font = "11px 'Spectral', serif";
      for (const l of labels) ctx.fillText(l.name, l.x, l.y);

      // Constellation names: all of them in "all" mode, only the focused one in "focus" mode
      if (mode !== "off") {
        ctx.textAlign = "center";
        for (const cn of cons) {
          const isFocus = cn.id === focusId;
          if (mode === "focus" && !isFocus) continue;
          const v = cn.v;
          const c = v[0] * fx + v[1] * fy + v[2] * fz;
          if (c < 0.1) continue;
          const altSin = v[0] * zx + v[1] * zy + v[2] * zz;
          if (altSin < -0.15) continue;
          const k = (2 / (1 + c)) * scale;
          const x = cx + k * (v[0] * rx + v[1] * ry + v[2] * rz);
          const y = cy - k * (v[0] * ux + v[1] * uy + v[2] * uz);
          if (x < 0 || x > w || y < 0 || y > h) continue;
          if (isFocus) {
            ctx.font = "600 16px 'Unica One', sans-serif";
            ctx.fillStyle = "rgba(195,220,255,0.95)";
          } else {
            ctx.font = "600 12px 'Unica One', sans-serif";
            ctx.fillStyle = "rgba(140,170,255,0.5)";
          }
          ctx.fillText(cn.name.toUpperCase(), x, y);
        }
        ctx.textAlign = "left";
      }

      // Horizon + cardinal points (projected in the ENU frame directly)
      const rightE = norm(cross(fwdE, upE));
      const projENU = (v: Vec3): [number, number, boolean] => {
        const c = dot(v, fwdE);
        if (c < 0.02) return [0, 0, false];
        const k = (2 / (1 + c)) * scale;
        return [cx + k * dot(v, rightE), cy - k * dot(v, upE), true];
      };
      ctx.strokeStyle = "rgba(233,180,90,0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let pen = false;
      for (let az = 0; az <= 360; az += 3) {
        const [x, y, vis] = projENU(azAltToENU(az, 0));
        if (!vis) { pen = false; continue; }
        if (pen) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        pen = true;
      }
      ctx.stroke();
      ctx.font = "700 14px 'Unica One', sans-serif";
      ctx.textAlign = "center";
      for (const [az, label] of [[0, "N"], [90, "E"], [180, "S"], [270, "W"]] as const) {
        const [x, y, vis] = projENU(azAltToENU(az, 0));
        if (vis) {
          ctx.fillStyle = "rgba(233,180,90,0.9)";
          ctx.fillText(label, x, y + 20);
        }
      }

      // Find-target guidance: pulsing ring on screen, edge arrow when off screen
      const tgt = targetRef.current;
      if (tgt) {
        const cn = consById.get(tgt.cons);
        if (cn) {
          const v = cn.v;
          const c = v[0] * fx + v[1] * fy + v[2] * fz;
          const sx = v[0] * rx + v[1] * ry + v[2] * rz;
          const sy = v[0] * ux + v[1] * uy + v[2] * uz;
          const sepDeg = Math.acos(Math.max(-1, Math.min(1, c))) * R2D;
          const k = c > 0.05 ? (2 / (1 + c)) * scale : 0;
          const px = cx + k * sx, py = cy - k * sy;
          const onScreen = c > 0.05 && px > 40 && px < w - 40 && py > 60 && py < h - 90;
          ctx.strokeStyle = "rgba(255,205,110,0.95)";
          ctx.fillStyle = "rgba(255,205,110,0.95)";
          if (onScreen) {
            const pulse = 24 + 6 * Math.sin(now / 280);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(px, py, pulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.font = "700 13px 'Unica One', sans-serif";
            ctx.fillText(tgt.label.toUpperCase(), px, py - pulse - 8);
          } else {
            const ang = Math.atan2(-sy, sx);
            const R = Math.min(w, h) * 0.36;
            const ax = cx + R * Math.cos(ang), ay = cy + R * Math.sin(ang);
            ctx.save();
            ctx.translate(ax, ay);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.moveTo(20, 0);
            ctx.lineTo(-6, -11);
            ctx.lineTo(-2, 0);
            ctx.lineTo(-6, 11);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            ctx.font = "700 12px 'Unica One', sans-serif";
            ctx.fillText(
              `${tgt.label.toUpperCase()} · ${Math.round(sepDeg)}°`,
              ax - 40 * Math.cos(ang),
              ay - 28 * Math.sin(ang),
            );
          }
        }
      }
      ctx.textAlign = "left";

      if (now - lastHud > 400) {
        lastHud = now;
        const fc = consById.get(focusId);
        setHud((prev) => {
          const az = Math.round(view.az), focus = fc && mode === "focus" ? fc.name : "";
          return prev.az === az && prev.focus === focus ? prev : { az, focus };
        });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Pointer controls
  useEffect(() => {
    const canvas = canvasRef.current!;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    let moved = false;

    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = false;
      if (pointers.size === 2) {
        const [p1, p2] = [...pointers.values()];
        pinchDist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const view = viewRef.current;
      const degPerPx = view.fov / Math.min(canvas.clientWidth, canvas.clientHeight);
      if (pointers.size === 1) {
        if (arModeRef.current) {
          // In AR mode a sideways drag nudges the compass calibration
          manualOffRef.current = wrap180(manualOffRef.current + dx * degPerPx);
        } else {
          view.az = ((view.az - dx * degPerPx) % 360 + 360) % 360;
          view.alt = Math.max(-30, Math.min(89.5, view.alt + dy * degPerPx));
        }
        dirtyRef.current = true;
      } else if (pointers.size === 2) {
        const [p1, p2] = [...pointers.values()];
        const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        if (pinchDist > 0) view.fov = Math.max(15, Math.min(110, view.fov * (pinchDist / d)));
        pinchDist = d;
        dirtyRef.current = true;
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (!moved && pointers.size === 0) pickStar(e.clientX, e.clientY);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const view = viewRef.current;
      view.fov = Math.max(15, Math.min(110, view.fov * (e.deltaY > 0 ? 1.1 : 0.9)));
      dirtyRef.current = true;
    };

    const pickStar = (px: number, py: number) => {
      const pc = pickRef.current;
      const cat = catalogRef.current;
      if (!pc || !cat) return setPicked(null);
      const { fwd, right, up, scale, w, h } = pc;
      let best: { name: string; mag: number; x: number; y: number; d: number } | null = null;
      for (const nm of cat.named) {
        const i = nm.idx;
        const v: Vec3 = [cat.starPos[i * 3], cat.starPos[i * 3 + 1], cat.starPos[i * 3 + 2]];
        const c = dot(v, fwd);
        if (c < 0.05) continue;
        const k = (2 / (1 + c)) * scale;
        const x = w / 2 + k * dot(v, right);
        const y = h / 2 - k * dot(v, up);
        const d = Math.hypot(x - px, y - py);
        if (d < 30 && (!best || d < best.d)) best = { name: nm.name, mag: nm.mag, x, y, d };
      }
      setPicked(best ? { name: best.name, mag: best.mag, x: best.x, y: best.y } : null);
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, []);

  useEffect(() => {
    document.title = "Vantablack — Night Sky";
  }, []);

  const cycleCons = () => {
    const next: ConsMode = consMode === "focus" ? "all" : consMode === "all" ? "off" : "focus";
    consModeRef.current = next;
    dirtyRef.current = true;
    setConsMode(next);
  };

  const chooseTarget = (t: { label: string; cons: string } | null) => {
    targetRef.current = t;
    dirtyRef.current = true;
    setTarget(t);
    setFindOpen(false);
  };

  const btn = (active: boolean) =>
    `rounded-full border px-4 py-2 font-display text-xs tracking-[0.2em] backdrop-blur transition-colors ${
      active
        ? "border-amber-300/70 bg-amber-300/15 text-amber-100"
        : "border-slate-500/40 bg-black/40 text-slate-300 hover:border-amber-200/50 hover:text-amber-100"
    }`;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#03030f] select-none">
      <canvas ref={canvasRef} className="h-full w-full touch-none" />

      {picked && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded border border-amber-200/30 bg-black/70 px-3 py-1.5 text-center backdrop-blur"
          style={{ left: picked.x, top: picked.y + 16 }}
        >
          <div className="font-display text-sm tracking-widest text-amber-100">{picked.name}</div>
          <div className="text-[10px] text-slate-400">magnitude {picked.mag.toFixed(1)}</div>
        </div>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4">
        <div>
          <h1 className="font-display text-xl tracking-[0.35em] text-amber-100/90">VANTABLACK</h1>
          <p className="mt-0.5 font-body text-[11px] italic text-slate-400">the sky above {locLabel}</p>
        </div>
        <div className="text-right">
          <div className="font-display text-sm tracking-[0.2em] text-amber-200/80">{hud.az}°</div>
          {hud.focus && <div className="font-body text-[11px] italic text-sky-200/70">{hud.focus}</div>}
        </div>
      </header>

      {arMode && (
        <p className="pointer-events-none absolute top-16 w-full text-center text-[11px] text-amber-200/60">
          sky misaligned? drag sideways to calibrate the compass
        </p>
      )}

      {findOpen && (
        <div className="absolute bottom-24 left-1/2 z-10 w-64 -translate-x-1/2 rounded-xl border border-slate-600/40 bg-black/80 p-3 backdrop-blur">
          <div className="mb-2 font-display text-xs tracking-[0.25em] text-slate-400">FIND IN THE SKY</div>
          <div className="grid grid-cols-2 gap-1.5">
            {FIND_TARGETS.map((t) => (
              <button
                key={t.label}
                onClick={() => chooseTarget(t)}
                className="rounded border border-slate-600/40 px-2 py-1.5 text-left font-body text-xs text-slate-200 hover:border-amber-200/50 hover:text-amber-100"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <footer className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 p-5">
        <button onClick={enableAR} className={btn(arMode)}>
          {arMode ? "AR ON" : "POINT AT SKY"}
        </button>
        <button onClick={cycleCons} className={btn(consMode !== "off")}>
          {consMode === "focus" ? "FOCUS" : consMode === "all" ? "ALL LINES" : "LINES OFF"}
        </button>
        {target ? (
          <button onClick={() => chooseTarget(null)} className={btn(true)}>
            ✕ {target.label.toUpperCase()}
          </button>
        ) : (
          <button onClick={() => setFindOpen((o) => !o)} className={btn(findOpen)}>
            FIND
          </button>
        )}
      </footer>

      <p className="pointer-events-none absolute bottom-1 w-full text-center text-[10px] text-slate-600">
        {arMode
          ? "sweep your phone across the sky · tap a bright star to identify it"
          : "drag to look · scroll or pinch to zoom · tap a bright star to identify it"}
      </p>
    </div>
  );
}
