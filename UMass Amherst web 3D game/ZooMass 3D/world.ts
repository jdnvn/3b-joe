import * as THREE from 'three';
import type { CampusData, OsmBuilding, OsmWay } from './data';

// Builds the campus from real OpenStreetMap footprints and 3D building parts.
// 1 unit = 2 meters, origin at the Campus Pond, north = -z.

export interface Landmark {
  name: string;
  position: THREE.Vector3;
  radius: number;
}

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  poly?: [number, number][]; // exact footprint for narrow-phase collision
}

export interface World {
  scene: THREE.Scene;
  landmarks: Landmark[];
  colliders: Collider[];
}

export function pointInPoly(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// ---------- Procedural facade textures ----------

const texCache = new Map<string, THREE.CanvasTexture>();

function canvasTexture(
  key: string,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  size = 512,
): THREE.CanvasTexture {
  const cached = texCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

type Style = 'brick' | 'concrete' | 'glass' | 'brownstone' | 'house';

function drawBrickField(
  ctx: CanvasRenderingContext2D,
  S: number,
  palette: string[],
  mortar: string,
) {
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, S, S);
  const bh = S / 40; // brick course height
  const bw = S / 14;
  for (let y = 0; y < S; y += bh) {
    const off = Math.round(y / bh) % 2 === 0 ? 0 : bw / 2;
    for (let x = -bw; x < S + bw; x += bw) {
      ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
      ctx.fillRect(x + off + 1, y + 1, bw - 2, bh - 2);
      // subtle per-brick shading
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(x + off + 1, y + bh - 3, bw - 2, 2);
    }
  }
}

function drawSash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
  frame = '#d8d2c4',
) {
  // stone sill + lintel
  ctx.fillStyle = '#cfc7b6';
  ctx.fillRect(x - w * 0.08, y + h, w * 1.16, h * 0.07);
  ctx.fillRect(x - w * 0.08, y - h * 0.07, w * 1.16, h * 0.07);
  // frame
  ctx.fillStyle = frame;
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  // glass with sky reflection
  const g = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  if (lit) {
    g.addColorStop(0, '#f8ecc0');
    g.addColorStop(0.6, '#e8d494');
    g.addColorStop(1, '#c9b276');
  } else {
    g.addColorStop(0, '#8fb4c8');
    g.addColorStop(0.35, '#4e6b7c');
    g.addColorStop(0.7, '#2e4350');
    g.addColorStop(1, '#243642');
  }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // diagonal glint
  if (!lit) {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.35);
    ctx.lineTo(x + w * 0.55, y);
    ctx.lineTo(x + w * 0.8, y);
    ctx.lineTo(x, y + h * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  // mullions
  ctx.strokeStyle = 'rgba(25,30,34,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.stroke();
}

// One texture tile = 2 structural bays × 1 floor (~7.6 m × 3.8 m at world scale).
function facadeTexture(style: Style, variant: number): THREE.CanvasTexture {
  return canvasTexture(`facade-${style}-${variant}`, (ctx, S) => {
    const lit = () => Math.random() < 0.22;

    if (style === 'glass') {
      // curtain wall: 4 panes wide, spandrel band per floor
      const g = ctx.createLinearGradient(0, 0, S * 0.3, S);
      g.addColorStop(0, '#b8d4e2');
      g.addColorStop(0.4, '#7fa4b8');
      g.addColorStop(0.75, '#5d8298');
      g.addColorStop(1, '#4a6b80');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      // reflected cloud streaks
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(
          Math.random() * S,
          Math.random() * S * 0.5,
          40 + Math.random() * 60,
          8 + Math.random() * 10,
          -0.4,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(38,52,60,0.85)';
      ctx.fillRect(0, S - S * 0.22, S, S * 0.22); // spandrel
      ctx.strokeStyle = 'rgba(30,42,50,0.9)';
      ctx.lineWidth = 5;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo((S / 4) * i, 0);
        ctx.lineTo((S / 4) * i, S);
        ctx.stroke();
      }
      ctx.strokeRect(0, 0, S, S);
      return;
    }

    if (style === 'concrete') {
      // brutalist board-formed concrete with deep-set windows
      ctx.fillStyle = variant % 2 ? '#a9a49b' : '#b3aea3';
      ctx.fillRect(0, 0, S, S);
      // board-form striations
      for (let y = 0; y < S; y += 6) {
        ctx.fillStyle = `rgba(${90 + Math.random() * 40},${88 + Math.random() * 38},${82 + Math.random() * 36},${0.06 + Math.random() * 0.1})`;
        ctx.fillRect(0, y, S, 3);
      }
      // weathering streaks from floor line
      for (let i = 0; i < 14; i++) {
        const x = Math.random() * S;
        ctx.fillStyle = 'rgba(70,66,60,0.1)';
        ctx.fillRect(x, 0, 3 + Math.random() * 5, S * (0.3 + Math.random() * 0.7));
      }
      // panel joints
      ctx.strokeStyle = 'rgba(60,58,52,0.55)';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, S, S);
      ctx.beginPath();
      ctx.moveTo(S / 2, 0);
      ctx.lineTo(S / 2, S);
      ctx.stroke();
      // two recessed slot windows
      for (const wx of [0.13, 0.63]) {
        ctx.fillStyle = 'rgba(40,40,38,0.9)';
        ctx.fillRect(S * (wx - 0.02), S * 0.26, S * 0.28, S * 0.46);
        drawSash(ctx, S * wx, S * 0.3, S * 0.24, S * 0.38, lit(), '#6e6a62');
      }
      // floor slab shadow
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, S - 8, S, 8);
      return;
    }

    if (style === 'house') {
      const sidings = ['#cfc6b2', '#c2cbc4', '#d8cfc0', '#bfc7cf'];
      ctx.fillStyle = sidings[variant % sidings.length];
      ctx.fillRect(0, 0, S, S);
      for (let y = 0; y < S; y += 14) {
        ctx.fillStyle = 'rgba(90,84,72,0.28)';
        ctx.fillRect(0, y + 12, S, 2);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(0, y, S, 2);
      }
      drawSash(ctx, S * 0.14, S * 0.3, S * 0.2, S * 0.42, lit(), '#f2ede2');
      drawSash(ctx, S * 0.62, S * 0.3, S * 0.2, S * 0.42, lit(), '#f2ede2');
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, S - 6, S, 6);
      return;
    }

    // brick & brownstone
    const palettes: Record<string, { bricks: string[]; mortar: string }> = {
      brick0: { bricks: ['#8e3d2c', '#98452f', '#813627', '#a34c34', '#8a3a2a'], mortar: '#b9a893' },
      brick1: { bricks: ['#96432c', '#a04d33', '#8b3d28', '#aa5639', '#913f2b'], mortar: '#c2b09a' },
      brick2: { bricks: ['#7e3524', '#883d2a', '#742f20', '#93452f', '#7a3223'], mortar: '#b0a08c' },
      brownstone: { bricks: ['#6d4438', '#77503f', '#5f3a2f', '#7d5744', '#684137'], mortar: '#8f7a66' },
    };
    const pal =
      style === 'brownstone' ? palettes.brownstone : palettes[`brick${variant % 3}`];
    drawBrickField(ctx, S, pal.bricks, pal.mortar);
    // two double-hung windows with stone sills
    drawSash(ctx, S * 0.14, S * 0.26, S * 0.22, S * 0.48, lit());
    drawSash(ctx, S * 0.62, S * 0.26, S * 0.22, S * 0.48, lit());
    // soldier-course band at floor line
    ctx.fillStyle = pal.bricks[0];
    ctx.fillRect(0, S - 12, S, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(0, S - 12, S, 3);
  });
}

function groundTexture(): THREE.CanvasTexture {
  return canvasTexture('grass', (ctx, S) => {
    ctx.fillStyle = '#5d8c46';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const g = 105 + Math.random() * 65;
      ctx.fillStyle = `rgba(${g * 0.55},${g},${g * 0.38},0.5)`;
      ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2 + Math.random() * 4);
    }
    // patchy worn areas
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = 'rgba(140,130,90,0.08)';
      ctx.beginPath();
      ctx.ellipse(
        Math.random() * S,
        Math.random() * S,
        20 + Math.random() * 50,
        14 + Math.random() * 30,
        Math.random() * 3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  });
}

// ---------- Building construction ----------

const roofDark = new THREE.MeshStandardMaterial({ color: 0x46433e, roughness: 0.95 });
const roofGravel = new THREE.MeshStandardMaterial({ color: 0x5c5850, roughness: 1 });
const roofShingle = new THREE.MeshStandardMaterial({ color: 0x4f3f38, roughness: 0.9 });

function styleFor(b: OsmBuilding): Style {
  const name = (b.n || '').toLowerCase();
  if (name.includes('chapel')) return 'brownstone';
  if (/(science|integrative|recreation|isenberg|design building|commonwealth honors)/.test(name))
    return 'glass';
  if (
    /(campus center|garage|lederle|herter|whitmore|fine arts|bromery|tobin|thompson|graduate research|mullins|stadium|arena|du bois)/.test(
      name,
    )
  )
    return name.includes('du bois') ? 'brick' : 'concrete';
  if (b.b === 'house' || b.b === 'detached' || b.b === 'garage' || b.b === 'shed') return 'house';
  if (b.b === 'apartments' && !b.n) return 'house';
  return 'brick';
}

// Top height in units. Known landmark towers get a floor even when OSM data is
// missing or only describes the podium.
function heightFor(b: OsmBuilding): number {
  const name = (b.n || '').toLowerCase();
  let h = 0;
  if (b.h) h = b.h * 0.5;
  else if (b.l) h = b.l * 1.75;
  if (name.includes('du bois')) h = Math.max(h, 44.5); // 28-story tower, ~89 m
  if (name.includes('lederle graduate research tower')) h = Math.max(h, 28);
  if (name.includes('campus center') && !name.includes('parking')) h = Math.max(h, 22);
  if (name.includes('john adams') || name.includes('john quincy adams')) h = Math.max(h, 33);
  if (name.includes('kennedy') || name.includes('coolidge') || name.includes('washington'))
    h = Math.max(h, 33);
  if (h > 0) return h;
  switch (b.b) {
    case 'dormitory':
      return 7;
    case 'university':
      return 6.5;
    case 'house':
    case 'detached':
      return 3.5;
    case 'garage':
    case 'shed':
    case 'roof':
      return 1.8;
    case 'apartments':
      return 5.5;
    case 'church':
      return 6;
    default:
      return b.part ? 3 : 4.5;
  }
}

function bboxOf(pts: [number, number][]) {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { minX, maxX, minZ, maxZ };
}

function hashPoly(pts: [number, number][]): number {
  let h = 0;
  for (const [x, z] of pts) h = (h * 31 + ((x * 10) | 0) + ((z * 10) | 0)) | 0;
  return Math.abs(h);
}

function extrudeBuilding(scene: THREE.Scene, b: OsmBuilding, colliders: Collider[]) {
  const pts = b.p;
  if (pts.length < 4) return;
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);

  const topH = heightFor(b);
  const minH = b.mh * 0.5;
  const depth = Math.max(topH - minH, 0.5);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // shape plane → ground plane, extrusion → up

  const style = styleFor(b);
  const variant = hashPoly(pts);
  const tex = facadeTexture(style, variant % 3).clone();
  tex.needsUpdate = true;
  // Side UVs are in world units; one tile = 2 bays wide × 1 floor tall
  tex.repeat.set(1 / 3.8, 1 / 1.9);
  const wallMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  // subtle per-building tint so identical materials don't look copy-pasted
  const tintSeed = (variant % 100) / 100;
  wallMat.color.setHSL(0.08, 0.06, 0.93 + tintSeed * 0.07);

  const roof =
    style === 'house' ? roofShingle : style === 'concrete' || style === 'glass' ? roofGravel : roofDark;
  const mesh = new THREE.Mesh(geo, [roof, wallMat]);
  mesh.position.y = minH;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  // Elevated bridge sections (e.g. the Bromery/FAC span) are walk-under, no collision
  if (minH < 1.2) {
    const bb = bboxOf(pts);
    colliders.push({ ...bb, poly: pts });
  }
}

// Merged flat ribbons for roads and walkways (thousands of segments → 1 mesh).
function ribbonMesh(ways: OsmWay[], width: number, color: number, y: number): THREE.Mesh {
  const positions: number[] = [];
  const half = width / 2;
  for (const way of ways) {
    const p = way.p;
    for (let i = 0; i < p.length - 1; i++) {
      const [x1, z1] = p[i];
      const [x2, z2] = p[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const nx = (-dz / len) * half;
      const nz = (dx / len) * half;
      positions.push(
        x1 + nx, y, z1 + nz,
        x2 + nx, y, z2 + nz,
        x2 - nx, y, z2 - nz,
        x1 + nx, y, z1 + nz,
        x2 - nx, y, z2 - nz,
        x1 - nx, y, z1 - nz,
      );
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 1 }));
  mesh.receiveShadow = true;
  return mesh;
}

function polyMesh(
  ways: OsmWay[],
  color: number,
  y: number,
  opts?: { rough?: number; metal?: number },
): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  for (const way of ways) {
    if (way.p.length < 4) continue;
    const shape = new THREE.Shape();
    shape.moveTo(way.p[0][0], -way.p[0][1]);
    for (let i = 1; i < way.p.length; i++) shape.lineTo(way.p[i][0], -way.p[i][1]);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color,
        roughness: opts?.rough ?? 1,
        metalness: opts?.metal ?? 0,
      }),
    );
    mesh.position.y = y;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}

function tree(scene: THREE.Scene, x: number, z: number, s = 1, autumn = false) {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 2.2 * s, 6),
    new THREE.MeshStandardMaterial({ color: 0x5b4023, roughness: 1 }),
  );
  trunk.position.set(x, 1.1 * s, z);
  trunk.castShadow = true;
  const canopyColor = autumn
    ? [0xb5651d, 0xc98136, 0x8f5c1f][Math.floor(Math.random() * 3)]
    : [0x2f6b2f, 0x3a7a35, 0x27591f][Math.floor(Math.random() * 3)];
  const mat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 1 });
  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3 * s, 1), mat);
  c1.position.set(x, 2.8 * s, z);
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 * s, 1), mat);
  c2.position.set(x + 0.7 * s, 2.2 * s, z + 0.3 * s);
  c1.castShadow = true;
  scene.add(trunk, c1, c2);
}

// Old Chapel with its clock tower and spire — built by hand if OSM lacks it.
function syntheticChapel(scene: THREE.Scene, colliders: Collider[], landmarks: Landmark[]) {
  const x = -24.7;
  const z = 52.9;
  const body: OsmBuilding = {
    n: 'Old Chapel',
    l: null,
    h: 13,
    mh: 0,
    b: 'university',
    part: false,
    p: [
      [x - 5, z - 8.5],
      [x + 5, z - 8.5],
      [x + 5, z + 8.5],
      [x - 5, z + 8.5],
      [x - 5, z - 8.5],
    ],
  };
  extrudeBuilding(scene, body, colliders);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7, 4.5, 4), roofShingle);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(0.82, 1, 1.4);
  roof.position.set(x, 8.7, z);
  roof.castShadow = true;
  scene.add(roof);
  const towerTex = facadeTexture('brownstone', 0).clone();
  towerTex.needsUpdate = true;
  towerTex.repeat.set(1 / 3.8, 1 / 1.9);
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 13, 4.5),
    new THREE.MeshStandardMaterial({ map: towerTex, roughness: 0.85 }),
  );
  tower.position.set(x, 6.5, z - 10.5);
  tower.castShadow = true;
  scene.add(tower);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.1, 5.5, 4), roofShingle);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(x, 15.7, z - 10.5);
  spire.castShadow = true;
  scene.add(spire);
  colliders.push({ minX: x - 3, maxX: x + 3, minZ: z - 13, maxZ: z - 8 });
  landmarks.push({ name: 'Old Chapel', position: new THREE.Vector3(x, 0, z), radius: 16 });
}

// ---------- World ----------

export function buildWorld(data: CampusData): World {
  const scene = new THREE.Scene();
  const skyColor = new THREE.Color(0x9cc8e8);
  scene.background = skyColor;
  scene.fog = new THREE.Fog(skyColor, 240, 800);

  const landmarks: Landmark[] = [];
  const colliders: Collider[] = [];

  const hemi = new THREE.HemisphereLight(0xe8f2ff, 0x51663f, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.6);
  sun.position.set(180, 260, -140);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.left = -450;
  sun.shadow.camera.right = 450;
  sun.shadow.camera.top = 450;
  sun.shadow.camera.bottom = -450;
  sun.shadow.camera.far = 1000;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  // Ground
  {
    const t = groundTexture().clone();
    t.needsUpdate = true;
    t.repeat.set(140, 140);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(2000, 2000),
      new THREE.MeshStandardMaterial({ map: t, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
  }

  // Clouds
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  for (let i = 0; i < 9; i++) {
    const cw = 40 + Math.random() * 70;
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(cw, cw * 0.35), cloudMat);
    cloud.rotation.x = -Math.PI / 2;
    cloud.position.set(
      (Math.random() - 0.5) * 1200,
      150 + Math.random() * 80,
      (Math.random() - 0.5) * 1200,
    );
    scene.add(cloud);
  }

  // Real roads and walkways
  scene.add(ribbonMesh(data.roads, 4.5, 0x3f3e3d, 0.015));
  scene.add(ribbonMesh(data.paths, 1.6, 0xb7b0a2, 0.02));

  // Water bodies
  for (const m of polyMesh(data.water, 0x2e5f8a, 0.05, { rough: 0.15, metal: 0.1 })) scene.add(m);
  landmarks.push({ name: 'Campus Pond', position: new THREE.Vector3(0, 0, 0), radius: 40 });

  // Athletic fields
  for (const m of polyMesh(data.pitches, 0x3f7d33, 0.025)) scene.add(m);

  // Buildings: where 3D parts exist for a footprint, the parts carry the massing
  // (e.g. the Du Bois tower above its podium), so skip the flat base to avoid
  // z-fighting and stubby duplicates.
  const parts = data.buildings.filter((b) => b.part);
  const bases = data.buildings.filter((b) => !b.part);
  const partBBs = parts.map((p) => bboxOf(p.p));

  const hasParts = (base: OsmBuilding) => {
    const bb = bboxOf(base.p);
    const cx = (bb.minX + bb.maxX) / 2;
    const cz = (bb.minZ + bb.maxZ) / 2;
    return partBBs.some(
      (p) => cx > p.minX - 5 && cx < p.maxX + 5 && cz > p.minZ - 5 && cz < p.maxZ + 5,
    );
  };

  for (const b of bases) {
    if (hasParts(b)) {
      // keep the footprint for collision and naming, render only a low plinth
      const bb = bboxOf(b.p);
      colliders.push({ ...bb, poly: b.p });
      extrudeBuilding(scene, { ...b, h: 1.6, l: null, n: null, part: true }, []);
    } else {
      extrudeBuilding(scene, b, colliders);
    }
    if (b.n) {
      const bb = bboxOf(b.p);
      const cx = (bb.minX + bb.maxX) / 2;
      const cz = (bb.minZ + bb.maxZ) / 2;
      const r = Math.min(Math.max(bb.maxX - bb.minX, bb.maxZ - bb.minZ) / 2 + 10, 45);
      landmarks.push({ name: b.n, position: new THREE.Vector3(cx, 0, cz), radius: r });
    }
  }
  for (const b of parts) extrudeBuilding(scene, b, colliders);

  // Old Chapel is a landmark players expect; synthesize it if OSM didn't provide it
  if (!landmarks.some((l) => l.name.toLowerCase().includes('chapel'))) {
    syntheticChapel(scene, colliders, landmarks);
  }

  // Ducks on the pond
  for (let i = 0; i < 5; i++) {
    const duck = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 8, 6),
      new THREE.MeshStandardMaterial({ color: i === 0 ? 0xffffff : 0x7a5c38 }),
    );
    duck.position.set((Math.random() - 0.5) * 50, 0.3, (Math.random() - 0.5) * 20);
    duck.scale.set(1.4, 0.8, 1);
    scene.add(duck);
  }

  // Trees on open ground (never inside a footprint or on water)
  const rng = (seed: number) => {
    let s = seed;
    return () => ((s = (s * 16807) % 2147483647), s / 2147483647);
  };
  const rand = rng(1337);
  const waterBBs = data.water.map((w) => ({ bb: bboxOf(w.p), poly: w.p }));
  const blocked = (x: number, z: number) => {
    for (const w of waterBBs) {
      if (
        x > w.bb.minX &&
        x < w.bb.maxX &&
        z > w.bb.minZ &&
        z < w.bb.maxZ &&
        pointInPoly(x, z, w.poly)
      )
        return true;
    }
    for (const c of colliders) {
      if (x > c.minX - 2 && x < c.maxX + 2 && z > c.minZ - 2 && z < c.maxZ + 2) return true;
    }
    return false;
  };
  for (let i = 0; i < 220; i++) {
    const x = (rand() - 0.5) * 900;
    const z = (rand() - 0.5) * 1100 + 60;
    if (blocked(x, z)) continue;
    tree(scene, x, z, 0.8 + rand() * 1.1, rand() < 0.3);
  }

  return { scene, landmarks, colliders };
}
