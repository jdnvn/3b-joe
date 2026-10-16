// Astronomy math + catalog preprocessing for the sky renderer.
import sky from "./skydata.json";

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

export type Vec3 = [number, number, number];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// Greenwich mean sidereal time in degrees (Meeus, accurate to well under 1 arcsecond here)
export function gmstDeg(date: Date): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545.0) / 36525;
  const g =
    280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * T * T - (T * T * T) / 38710000;
  return ((g % 360) + 360) % 360;
}

// IAU 1976 precession matrix, J2000 → mean equator/equinox of date.
export function precessionMatrix(date: Date): number[] {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545.0) / 36525;
  const s = D2R / 3600; // arcsec → rad
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) * s;
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) * s;
  const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) * s;
  const cz = Math.cos(zeta), sz = Math.sin(zeta);
  const cZ = Math.cos(z), sZ = Math.sin(z);
  const ct = Math.cos(theta), st = Math.sin(theta);
  // P = Rz(-z) · Ry(theta) · Rz(-zeta)
  return [
    cZ * ct * cz - sZ * sz, -cZ * ct * sz - sZ * cz, -cZ * st,
    sZ * ct * cz + cZ * sz, -sZ * ct * sz + cZ * cz, -sZ * st,
    st * cz, -st * sz, ct,
  ];
}

const applyMat = (m: number[], v: Vec3): Vec3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

const raDecVec = (raDeg: number, decDeg: number): Vec3 => {
  const r = raDeg * D2R, d = decDeg * D2R;
  return [Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)];
};

// Spherical interpolation between two unit vectors
function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const cosO = Math.max(-1, Math.min(1, dot(a, b)));
  const O = Math.acos(cosO);
  if (O < 1e-6) return a;
  const sO = Math.sin(O);
  const ka = Math.sin((1 - t) * O) / sO;
  const kb = Math.sin(t * O) / sO;
  return [ka * a[0] + kb * b[0], ka * a[1] + kb * b[1], ka * a[2] + kb * b[2]];
}

// Convert an ENU direction to the equatorial (RA) frame for lat (rad) and LST (rad)
export function enuToEq(v: Vec3, sinPhi: number, cosPhi: number, sinL: number, cosL: number): Vec3 {
  const [E, N, U] = v;
  const x = -N * sinPhi + U * cosPhi;
  const y = -E;
  const z = N * cosPhi + U * sinPhi;
  return [x * cosL + y * sinL, x * sinL - y * cosL, z];
}

export function azAltToENU(azDeg: number, altDeg: number): Vec3 {
  const az = azDeg * D2R, alt = altDeg * D2R;
  return [Math.cos(alt) * Math.sin(az), Math.cos(alt) * Math.cos(az), Math.sin(alt)];
}

// Device orientation → camera forward/up in ENU
export function orientationCamera(alpha: number, beta: number, gamma: number, screenDeg: number): { fwd: Vec3; up: Vec3 } {
  const a = alpha * D2R, b = beta * D2R, g = gamma * D2R;
  const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  const m = [
    [cA * cG - sA * sB * sG, -sA * cB, cA * sG + sA * sB * cG],
    [sA * cG + cA * sB * sG, cA * cB, sA * sG - cA * sB * cG],
    [-cB * sG, sB, cB * cG],
  ];
  const s = -screenDeg * D2R, cS = Math.cos(s), sS = Math.sin(s);
  const apply = (v: Vec3): Vec3 => [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
  return { fwd: norm(apply([0, 0, -1])), up: norm(apply([-sS, cS, 0])) };
}

// B−V color index → RGB
export function bvColor(bv: number): [number, number, number] {
  const t = Math.max(-0.4, Math.min(2.0, bv));
  if (t < 0.4) {
    const k = (t + 0.4) / 0.8;
    return [Math.round(155 + 100 * k), Math.round(176 + 79 * k), 255];
  }
  const k = Math.min(1, (t - 0.4) / 1.2);
  return [255, Math.round(244 - 90 * k), Math.round(234 - 130 * k)];
}

export const COLOR_BINS = 8;
export function bvBin(bv: number): number {
  return Math.max(0, Math.min(COLOR_BINS - 1, Math.round(((bv + 0.4) / 2.4) * (COLOR_BINS - 1))));
}
export function binColor(bin: number): [number, number, number] {
  return bvColor((bin / (COLOR_BINS - 1)) * 2.4 - 0.4);
}

export interface Catalog {
  // Stars sorted by magnitude, unit vectors in equatorial frame of date
  starPos: Float32Array; // 3 per star
  starMag: Float32Array;
  starBin: Uint8Array;
  starCount: number;
  named: { name: string; mag: number; idx: number }[];
  // Constellation polylines, great-circle subdivided; NaN triple marks a pen-up break
  linePos: Float32Array;
  linePts: number;
  // Point-index range of each constellation within linePos
  lineRanges: { id: string; start: number; end: number }[];
  cons: { id: string; name: string; v: Vec3 }[];
}

type Star = [number, number, number, number, string];

// Build the catalog precessed to the current date (called once; the sky moves
// via sidereal time, precession drift within a session is negligible).
export function buildCatalog(): Catalog {
  const P = precessionMatrix(new Date());
  const stars = (sky.stars as Star[]).slice().sort((a, b) => a[2] - b[2]);
  const n = stars.length;
  const starPos = new Float32Array(n * 3);
  const starMag = new Float32Array(n);
  const starBin = new Uint8Array(n);
  const named: Catalog["named"] = [];
  stars.forEach((s, i) => {
    const v = applyMat(P, raDecVec(s[0], s[1]));
    starPos[i * 3] = v[0];
    starPos[i * 3 + 1] = v[1];
    starPos[i * 3 + 2] = v[2];
    starMag[i] = s[2];
    starBin[i] = bvBin(s[3]);
    if (s[4]) named.push({ name: s[4], mag: s[2], idx: i });
  });

  const pts: number[] = [];
  const lineRanges: Catalog["lineRanges"] = [];
  const maxStep = 3 * D2R;
  for (const l of sky.lines as { id: string; seg: number[][][] }[]) {
    const start = pts.length / 3;
    for (const line of l.seg) {
      const vecs = line.map(([ra, dec]) => applyMat(P, raDecVec(ra, dec)));
      for (let i = 0; i < vecs.length; i++) {
        if (i === 0) {
          pts.push(NaN, NaN, NaN);
          pts.push(...vecs[0]);
          continue;
        }
        const a = vecs[i - 1], b = vecs[i];
        const ang = Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
        const steps = Math.max(1, Math.ceil(ang / maxStep));
        for (let k = 1; k <= steps; k++) pts.push(...slerp(a, b, k / steps));
      }
    }
    lineRanges.push({ id: l.id, start, end: pts.length / 3 });
  }
  const linePos = new Float32Array(pts);

  const cons = (sky.cons as { id: string; name: string; ra: number; dec: number }[]).map((c) => ({
    id: c.id,
    name: c.name,
    v: applyMat(P, raDecVec(c.ra, c.dec)),
  }));

  return { starPos, starMag, starBin, starCount: n, named, linePos, linePts: pts.length / 3, lineRanges, cons };
}

// Bennett atmospheric refraction: true altitude (rad) → apparent lift (rad)
export function refractionRad(altRad: number): number {
  const h = altRad * R2D;
  if (h < -1 || h > 15) return 0;
  return ((1 / Math.tan((h + 7.31 / (h + 4.4)) * D2R)) / 60) * D2R;
}
