import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { buildWorld, pointInPoly, type Landmark, type Collider } from './world';
import { fetchCampus, type Center } from './data';
import { Multiplayer, selfId } from './multiplayer';

export const CAMPUSES: Record<string, { name: string; lat: number; lon: number }> = {
  umass: { name: 'UMass Amherst', lat: 42.38995, lon: -72.5266 },
  amherst: { name: 'Amherst College', lat: 42.3709, lon: -72.517 },
  smith: { name: 'Smith College', lat: 42.317, lon: -72.6412 },
  holyoke: { name: 'Mount Holyoke', lat: 42.2557, lon: -72.5746 },
  harvard: { name: 'Harvard', lat: 42.3744, lon: -71.1169 },
  mit: { name: 'MIT', lat: 42.3592, lon: -71.0935 },
  bu: { name: 'Boston University', lat: 42.3505, lon: -71.1054 },
  unh: { name: 'UNH Durham', lat: 43.134, lon: -70.9264 },
};

function activeCampus(): { slug: string; center: Center; name: string } {
  const raw = new URLSearchParams(window.location.search).get('campus') ?? 'umass';
  const preset = CAMPUSES[raw];
  if (preset) return { slug: raw, center: { lat: preset.lat, lon: preset.lon }, name: preset.name };
  const m = raw.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  if (m) {
    return {
      slug: raw,
      center: { lat: parseFloat(m[1]), lon: parseFloat(m[2]) },
      name: `${m[1]}, ${m[2]}`,
    };
  }
  return { slug: 'umass', center: CAMPUSES.umass, name: CAMPUSES.umass.name };
}

// Photorealistic-tiles mode runs in meters; the OSM fallback world in 1u = 2m.
const PHYS = {
  tiles: { eye: 1.7, walk: 9, sprint: 20, jump: 6, gravity: 20, bound: 1100, stepUp: 2.6 },
  osm: { eye: 0.85, walk: 4.5, sprint: 10, jump: 3.4, gravity: 9.5, bound: 700, stepUp: 0 },
};

function tileProxyRoot(): string {
  const base = (window as any).__ROUTE_PATH__ as string;
  return `${base.replace(/\/zoomass$/, '/zoomass-tiles')}/v1/3dtiles/root.json`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const joyBaseRef = useRef<HTMLDivElement>(null);
  const joyKnobRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLButtonElement>(null);
  const sprintRef = useRef<HTMLButtonElement>(null);
  const isTouch =
    typeof window !== 'undefined' && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);
  const [playing, setPlaying] = useState(false);
  const [nearby, setNearby] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [mode, setMode] = useState<'tiles' | 'osm'>('tiles');
  const [debug, setDebug] = useState('starting');
  const campus = useRef(typeof window !== 'undefined' ? activeCampus() : null!);
  const [drone, setDrone] = useState(false);
  const [others, setOthers] = useState(0);
  const [name, setName] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : (localStorage.getItem('zoomass-player-name') ?? `Minuteman ${Math.floor(Math.random() * 900 + 100)}`),
  );
  const nameRef = useRef(name);
  nameRef.current = name;
  const mpRef = useRef<Multiplayer | null>(null);
  const playingRef = useRef(false);
  playingRef.current = playing;
  const startRef = useRef<() => void>(() => {});
  const droneRef = useRef<() => void>(() => {});

  useEffect(() => {
    const { center, name } = campus.current;
    document.title = `ZooMass 3D — ${name}`;
    const canvas = canvasRef.current!;
    let disposed = false;
    const cleanups: Array<() => void> = [];

    (async () => {
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      cleanups.push(() => renderer.dispose());

      const camera = new THREE.PerspectiveCamera(
        70,
        window.innerWidth / window.innerHeight,
        0.1,
        12000,
      );

      // ---- Try photorealistic Google 3D Tiles (via the key-holding proxy) ----
      let useTiles = true;
      try {
        const probe = await fetch(tileProxyRoot());
        if (!probe.ok) throw new Error(`tiles probe ${probe.status}`);
      } catch (e) {
        console.warn('Photorealistic tiles unavailable, falling back to OSM world', e);
        useTiles = false;
      }
      if (disposed) return;

      let scene: THREE.Scene;
      let landmarks: Landmark[] = [];
      let colliders: Collider[] = [];
      let tiles: TilesRenderer | null = null;
      const phys = useTiles ? PHYS.tiles : PHYS.osm;

      if (useTiles) {
        scene = new THREE.Scene();
        const sky = new THREE.Color(0x9cc8e8);
        scene.background = sky;
        scene.fog = new THREE.Fog(sky, 2000, 9000);
        scene.add(new THREE.AmbientLight(0xffffff, 2.2)); // tiles have baked lighting

        tiles = new TilesRenderer(tileProxyRoot());
        // Tileset URIs come back as origin-absolute /v1/... paths; remap them
        // onto the proxy's base path (which carries any draft-branch prefix).
        const proxyBase = ((window as any).__ROUTE_PATH__ as string).replace(
          /\/zoomass$/,
          '/zoomass-tiles',
        );
        // Google's nested tilesets omit ?session= and expect the client to
        // carry it forward, so remember it and stamp it onto sessionless URLs.
        let session = '';
        (tiles as any).preprocessURL = (uri: string | URL) => {
          const u = new URL(String(uri), window.location.origin);
          if (u.origin !== window.location.origin) return String(uri);
          let path = u.pathname;
          const qseg = path.indexOf('/__q__/');
          if (qseg !== -1) path = path.slice(0, qseg);
          const i = path.indexOf('/v1/3dtiles');
          if (i === -1) return String(uri);
          const sp = u.searchParams.get('session');
          if (sp) session = sp;
          else if (session) u.searchParams.set('session', session);
          // The route runtime drops query strings, so tuck the query into the
          // path as /__q__/<query>/t.<ext>; the trailing filename keeps the
          // extension the tiles library uses to pick a parser.
          const ext = path.match(/\.(\w+)$/)?.[1] ?? 'bin';
          const q = u.search ? `/__q__/${u.search.slice(1)}/t.${ext}` : '';
          return `${window.location.origin}${proxyBase}${path.slice(i)}${q}`;
        };
        const draco = new DRACOLoader();
        draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
        const gltf = new GLTFLoader(tiles.manager);
        gltf.setDRACOLoader(draco);
        // no $ anchor: tile URLs carry ?session=... query strings
        tiles.manager.addHandler(/\.(gltf|glb)/, gltf);
        tiles.setCamera(camera);

        // On-screen diagnostics (no devtools on mobile)
        let lastErr = '';
        const onErr = (e: ErrorEvent) => {
          lastErr = e.message?.slice(0, 120) ?? 'error';
        };
        const onRej = (e: PromiseRejectionEvent) => {
          lastErr = String((e.reason as any)?.message ?? e.reason).slice(0, 120);
        };
        window.addEventListener('error', onErr);
        window.addEventListener('unhandledrejection', onRej);
        let tilesetLoaded = false;
        tiles.addEventListener('load-tile-set' as any, () => {
          tilesetLoaded = true;
        });
        tiles.addEventListener('load-error' as any, (e: any) => {
          lastErr = `tile: ${String(e?.error?.message ?? e?.url ?? 'load error').slice(0, 110)}`;
        });
        const dbgTimer = window.setInterval(() => {
          const s: any = (tiles as any)?.stats ?? {};
          const kids = tiles?.group.children.length ?? 0;
          setDebug(
            `set:${tilesetLoaded ? 'y' : 'n'} dl:${s.downloading ?? '?'} par:${s.parsing ?? '?'} fail:${s.failed ?? '?'} obj:${kids} y:${camera.position.y.toFixed(0)}${lastErr ? ` | ${lastErr}` : ''}`,
          );
        }, 1000);
        cleanups.push(() => {
          window.clearInterval(dbgTimer);
          window.removeEventListener('error', onErr);
          window.removeEventListener('unhandledrejection', onRej);
        });
        tiles.setResolutionFromRenderer(camera, renderer);
        // Aggressive detail target pulls the highest-LOD tiles near the player
        tiles.errorTarget = isTouch ? 6 : 4;
        const lru = (tiles as any).lruCache;
        if (lru) {
          lru.minSize = 900;
          lru.maxSize = 1500;
        }
        const maxAniso = renderer.capabilities.getMaxAnisotropy();
        tiles.addEventListener('load-model' as any, (e: any) => {
          e.scene?.traverse((o: any) => {
            const map = o.material?.map;
            if (map) {
              map.anisotropy = Math.min(8, maxAniso);
              map.needsUpdate = true;
            }
          });
        });
        (tiles as any).setLatLonToYUp(
          center.lat * THREE.MathUtils.DEG2RAD,
          center.lon * THREE.MathUtils.DEG2RAD,
        );
        scene.add(tiles.group);
        cleanups.push(() => tiles?.dispose());

        // Landmark names still come from OSM (best effort, meters = OSM units × 2)
        fetchCampus(center)
          .then((data) => {
            if (disposed) return;
            for (const b of data.buildings) {
              if (!b.n || b.part) continue;
              let minX = Infinity,
                maxX = -Infinity,
                minZ = Infinity,
                maxZ = -Infinity;
              for (const [x, z] of b.p) {
                minX = Math.min(minX, x);
                maxX = Math.max(maxX, x);
                minZ = Math.min(minZ, z);
                maxZ = Math.max(maxZ, z);
              }
              landmarks.push({
                name: b.n,
                position: new THREE.Vector3(minX + maxX, 0, minZ + maxZ), // ×2 scale: (min+max)/2 × 2
                radius: Math.min(Math.max(maxX - minX, maxZ - minZ) + 20, 90),
              });
            }
          })
          .catch((e) => console.warn('Landmark names unavailable', e));
      } else {
        let campusData;
        try {
          campusData = await fetchCampus(center);
        } catch (e) {
          console.error('Campus data load failed', e);
          if (!disposed) setStatus('error');
          return;
        }
        if (disposed) return;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        const world = buildWorld(campusData);
        scene = world.scene;
        landmarks = world.landmarks;
        colliders = world.colliders;
      }
      setMode(useTiles ? 'tiles' : 'osm');

      const collides = (x: number, z: number, cs: Collider[]) =>
        cs.some(
          (c) =>
            x > c.minX &&
            x < c.maxX &&
            z > c.minZ &&
            z < c.maxZ &&
            (!c.poly || pointInPoly(x, z, c.poly)),
        );

      if (useTiles) {
        camera.position.set(0, 400, 0); // settled onto the ground by the raycaster
      } else {
        const lib = landmarks.find((l) => l.name.toLowerCase().includes('du bois'));
        let sx = lib ? lib.position.x : 0;
        let sz = lib ? lib.position.z + lib.radius + 8 : 30;
        for (let i = 0; i < 80 && collides(sx, sz, colliders); i++) sz += 2;
        camera.position.set(sx, phys.eye, sz);
      }

      let yaw = 0;
      let pitch = 0;
      const keys = new Set<string>();
      let velY = 0;
      let onGround = !useTiles;
      let grounded = !useTiles; // tiles mode: false until terrain streams in
      // Drone mode floats the eye 12 m up — aerial photogrammetry looks far
      // better from above than at true street level.
      const eye = { v: phys.eye };
      droneRef.current = () => {
        if (!useTiles) return;
        const up = eye.v < 3;
        eye.v = up ? 12 : phys.eye;
        setDrone(up);
      };
      // Multiplayer: coordinates only line up between clients in the same
      // render mode, so the channel keys on campus + mode.
      const mp = new Multiplayer(
        scene,
        `${campus.current.slug}:${useTiles ? 'tiles' : 'osm'}`,
        selfId(),
        nameRef.current,
        useTiles ? 1 : 0.5,
        setOthers,
      );
      mpRef.current = mp;
      cleanups.push(
        mp.start(() => ({
          x: camera.position.x,
          y: camera.position.y,
          z: camera.position.z,
          yaw,
          eye: eye.v,
        })),
      );
      cleanups.push(() => {
        mpRef.current = null;
      });

      const joy = { active: false, id: -1, x: 0, y: 0 };
      const look = { id: -1, lastX: 0, lastY: 0 };
      let jumpQueued = false;
      let sprintHeld = false;
      const raycaster = new THREE.Raycaster();
      const DOWN = new THREE.Vector3(0, -1, 0);

      const groundHeight = (x: number, z: number, fromY: number): number | null => {
        if (!tiles) return 0;
        raycaster.set(new THREE.Vector3(x, fromY + 120, z), DOWN);
        raycaster.far = 1000;
        const hits = raycaster.intersectObject(tiles.group, true);
        return hits.length ? hits[0].point.y : null;
      };

      const onResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        tiles?.setResolutionFromRenderer(camera, renderer);
      };
      const onKeyDown = (e: KeyboardEvent) => {
        keys.add(e.code);
        if (e.code === 'Space') e.preventDefault();
        if (e.code === 'KeyF') droneRef.current();
      };
      const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
      const onMouseMove = (e: MouseEvent) => {
        if (document.pointerLockElement !== canvas) return;
        yaw -= e.movementX * 0.0022;
        pitch = Math.max(-1.45, Math.min(1.45, pitch - e.movementY * 0.0022));
      };
      const onLockChange = () => {
        if (!isTouch) setPlaying(document.pointerLockElement === canvas);
      };
      const onClick = () => {
        if (isTouch) {
          setPlaying(true);
          return;
        }
        if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
      };
      startRef.current = onClick;

      const onTouchStart = (e: TouchEvent) => {
        if (!playingRef.current) {
          setPlaying(true);
          return;
        }
        for (const t of Array.from(e.changedTouches)) {
          if (look.id === -1) {
            look.id = t.identifier;
            look.lastX = t.clientX;
            look.lastY = t.clientY;
          }
        }
        e.preventDefault();
      };
      const onTouchMove = (e: TouchEvent) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === look.id) {
            yaw -= (t.clientX - look.lastX) * 0.005;
            pitch = Math.max(-1.45, Math.min(1.45, pitch - (t.clientY - look.lastY) * 0.005));
            look.lastX = t.clientX;
            look.lastY = t.clientY;
          }
        }
        e.preventDefault();
      };
      const onTouchEnd = (e: TouchEvent) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === look.id) look.id = -1;
        }
      };

      const joyBase = joyBaseRef.current;
      const joyKnob = joyKnobRef.current;
      const setKnob = (dx: number, dy: number) => {
        if (joyKnob) joyKnob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
      };
      const joyStart = (e: TouchEvent) => {
        const t = e.changedTouches[0];
        joy.active = true;
        joy.id = t.identifier;
        e.preventDefault();
        e.stopPropagation();
      };
      const joyMove = (e: TouchEvent) => {
        if (!joy.active || !joyBase) return;
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier !== joy.id) continue;
          const r = joyBase.getBoundingClientRect();
          let dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2);
          let dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
          const len = Math.hypot(dx, dy);
          if (len > 1) {
            dx /= len;
            dy /= len;
          }
          joy.x = dx;
          joy.y = dy;
          setKnob(dx, dy);
        }
        e.preventDefault();
        e.stopPropagation();
      };
      const joyEnd = (e: TouchEvent) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === joy.id) {
            joy.active = false;
            joy.id = -1;
            joy.x = 0;
            joy.y = 0;
            setKnob(0, 0);
          }
        }
        e.stopPropagation();
      };
      const jumpBtn = jumpRef.current;
      const sprintBtn = sprintRef.current;
      const onJump = (e: TouchEvent) => {
        jumpQueued = true;
        e.preventDefault();
        e.stopPropagation();
      };
      const sprintOn = (e: TouchEvent) => {
        sprintHeld = true;
        e.preventDefault();
        e.stopPropagation();
      };
      const sprintOff = () => {
        sprintHeld = false;
      };

      window.addEventListener('resize', onResize);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('mousemove', onMouseMove);
      document.addEventListener('pointerlockchange', onLockChange);
      canvas.addEventListener('click', onClick);
      canvas.addEventListener('touchstart', onTouchStart, { passive: false });
      canvas.addEventListener('touchmove', onTouchMove, { passive: false });
      canvas.addEventListener('touchend', onTouchEnd);
      canvas.addEventListener('touchcancel', onTouchEnd);
      joyBase?.addEventListener('touchstart', joyStart, { passive: false });
      joyBase?.addEventListener('touchmove', joyMove, { passive: false });
      joyBase?.addEventListener('touchend', joyEnd);
      joyBase?.addEventListener('touchcancel', joyEnd);
      jumpBtn?.addEventListener('touchstart', onJump, { passive: false });
      sprintBtn?.addEventListener('touchstart', sprintOn, { passive: false });
      sprintBtn?.addEventListener('touchend', sprintOff);
      sprintBtn?.addEventListener('touchcancel', sprintOff);
      cleanups.push(() => {
        window.removeEventListener('resize', onResize);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('pointerlockchange', onLockChange);
        canvas.removeEventListener('click', onClick);
        canvas.removeEventListener('touchstart', onTouchStart);
        canvas.removeEventListener('touchmove', onTouchMove);
        canvas.removeEventListener('touchend', onTouchEnd);
        canvas.removeEventListener('touchcancel', onTouchEnd);
        joyBase?.removeEventListener('touchstart', joyStart);
        joyBase?.removeEventListener('touchmove', joyMove);
        joyBase?.removeEventListener('touchend', joyEnd);
        joyBase?.removeEventListener('touchcancel', joyEnd);
        jumpBtn?.removeEventListener('touchstart', onJump);
        sprintBtn?.removeEventListener('touchstart', sprintOn);
        sprintBtn?.removeEventListener('touchend', sprintOff);
        sprintBtn?.removeEventListener('touchcancel', sprintOff);
      });

      let last = performance.now();
      let nearbyName: string | null = null;
      let raf = 0;

      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;

        const speed =
          keys.has('ShiftLeft') || keys.has('ShiftRight') || sprintHeld ? phys.sprint : phys.walk;
        let fwd =
          (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
          (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
        let strafe =
          (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
          (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
        if (fwd && strafe) {
          fwd *= Math.SQRT1_2;
          strafe *= Math.SQRT1_2;
        }
        if (joy.active) {
          fwd = -joy.y;
          strafe = joy.x;
        }

        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        const dx = (-sin * fwd + cos * strafe) * speed * dt;
        const dz = (-cos * fwd - sin * strafe) * speed * dt;
        const nx = camera.position.x + dx;
        const nz = camera.position.z + dz;

        if (tiles) {
          // Terrain-following physics on the streamed photogrammetry mesh
          const hereY = camera.position.y - eye.v;
          if (!grounded) {
            const g = groundHeight(camera.position.x, camera.position.z, camera.position.y);
            if (g !== null) {
              camera.position.y = g + eye.v;
              grounded = true;
              onGround = true;
            }
          } else {
            const aheadG = groundHeight(nx, nz, camera.position.y);
            // block walking into faces taller than a big step (building walls);
            // drone mode floats over everything
            if (aheadG !== null && (eye.v > 3 || aheadG - hereY <= phys.stepUp)) {
              camera.position.x = nx;
              camera.position.z = nz;
            } else if (aheadG === null) {
              camera.position.x = nx;
              camera.position.z = nz;
            }
            if ((keys.has('Space') || jumpQueued) && onGround) {
              velY = phys.jump;
              onGround = false;
            }
            jumpQueued = false;
            const g = groundHeight(camera.position.x, camera.position.z, camera.position.y);
            const floorY = (g ?? hereY) + eye.v;
            if (onGround) {
              // glide up/down slopes smoothly
              camera.position.y += (floorY - camera.position.y) * Math.min(1, dt * 14);
            } else {
              velY -= phys.gravity * dt;
              camera.position.y += velY * dt;
              if (camera.position.y <= floorY) {
                camera.position.y = floorY;
                velY = 0;
                onGround = true;
              }
            }
          }
        } else {
          const stuck = collides(camera.position.x, camera.position.z, colliders);
          if (stuck || !collides(nx, camera.position.z, colliders)) camera.position.x = nx;
          if (stuck || !collides(camera.position.x, nz, colliders)) camera.position.z = nz;
          if ((keys.has('Space') || jumpQueued) && onGround) {
            velY = phys.jump;
            onGround = false;
          }
          jumpQueued = false;
          if (!onGround) {
            velY -= phys.gravity * dt;
            camera.position.y += velY * dt;
            if (camera.position.y <= phys.eye) {
              camera.position.y = phys.eye;
              velY = 0;
              onGround = true;
            }
          }
        }
        camera.position.x = Math.max(-phys.bound, Math.min(phys.bound, camera.position.x));
        camera.position.z = Math.max(-phys.bound, Math.min(phys.bound, camera.position.z));

        camera.rotation.order = 'YXZ';
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        let best: Landmark | null = null;
        let bestD = Infinity;
        for (const l of landmarks) {
          const d = Math.hypot(camera.position.x - l.position.x, camera.position.z - l.position.z);
          if (d < l.radius && d < bestD) {
            best = l;
            bestD = d;
          }
        }
        const name = best?.name ?? null;
        if (name !== nearbyName) {
          nearbyName = name;
          setNearby(name);
        }

        mp.update(dt);
        if (tiles) {
          camera.updateMatrixWorld();
          tiles.update();
        }
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(tick);
      cleanups.push(() => cancelAnimationFrame(raf));

      setStatus('ready');
    })();

    return () => {
      disposed = true;
      for (const fn of cleanups) fn();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('zoomass-player-name', name);
    mpRef.current?.setName(name.trim() || 'Minuteman');
  }, [name]);

  const campusName = campus.current?.name ?? 'UMass Amherst';
  const campusSlug = campus.current?.slug ?? 'umass';

  return (
    <div className="fixed inset-0 touch-none overflow-hidden bg-sky-300 select-none">
      <canvas ref={canvasRef} className="block h-full w-full" />

      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60">
          <div className="text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />
            <div className="mt-4 text-sm font-semibold text-white">Loading {campusName}…</div>
            <div className="mt-1 text-xs text-white/70">Streaming photorealistic 3D tiles</div>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60">
          <div className="mx-4 max-w-sm rounded-2xl bg-white/95 p-6 text-center shadow-2xl">
            <div className="text-lg font-bold text-red-900">Couldn't load the campus</div>
            <p className="mt-2 text-sm text-stone-600">
              Both the 3D tile service and the map fallback failed. Refresh to try again.
            </p>
          </div>
        </div>
      )}

      {status === 'ready' && !playing && (
        <div
          className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/50"
          onClick={() => startRef.current()}
          onTouchEnd={(e) => {
            e.preventDefault();
            startRef.current();
          }}
        >
          <div
            className="mx-4 max-w-md rounded-2xl bg-white/95 p-8 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <div className="text-3xl font-black tracking-tight text-red-900">ZooMass 3D</div>
            <div className="mt-1 text-sm font-medium text-stone-500">
              {mode === 'tiles' ? 'Photorealistic · Google 3D Tiles' : 'Map mode (tiles offline)'}
            </div>
            <select
              className="mt-4 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800"
              value={CAMPUSES[campusSlug] ? campusSlug : 'umass'}
              onChange={(e) => {
                window.location.search = `?campus=${e.target.value}`;
              }}
            >
              {Object.entries(CAMPUSES).map(([slug, c]) => (
                <option key={slug} value={slug}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              className="mt-3 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-800"
              value={name}
              maxLength={24}
              placeholder="Your name"
              onChange={(e) => setName(e.target.value)}
            />
            <div className="mt-2 text-xs font-semibold text-stone-500">
              {others === 0
                ? 'No one else here yet — share the link'
                : `${others} other player${others === 1 ? '' : 's'} on this campus`}
            </div>
            {isTouch ? (
              <p className="mt-4 text-sm text-stone-700">
                Tap outside this card to start. Move with the <b>left joystick</b>, drag to{' '}
                <b>look</b>, plus <b>Jump</b> and <b>Sprint</b> buttons.
              </p>
            ) : (
              <p className="mt-4 text-sm text-stone-700">
                Click outside this card to start. Walk with <b>WASD</b>, look with the <b>mouse</b>,
                hold <b>Shift</b> to sprint, <b>Space</b> to jump, <b>Esc</b> to release.
              </p>
            )}
          </div>
        </div>
      )}

      {status === 'ready' && playing && (
        <>
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 ring-1 ring-black/30" />
          <div className="pointer-events-none absolute left-4 top-4 rounded-lg bg-black/40 px-3 py-1.5 text-xs font-semibold text-white">
            ZooMass 3D · {campusName} · {others + 1} online
          </div>
          {mode === 'tiles' && (
            <button
              className={`absolute left-4 top-14 rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${drone ? 'bg-red-700/80' : 'bg-black/40'}`}
              onClick={() => droneRef.current()}
              onTouchEnd={(e) => {
                e.preventDefault();
                e.stopPropagation();
                droneRef.current();
              }}
            >
              {drone ? 'Walk (F)' : 'Drone (F)'}
            </button>
          )}
          {nearby && (
            <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-5 py-2 text-sm font-semibold text-white shadow-lg sm:bottom-8">
              {nearby}
            </div>
          )}
        </>
      )}

      {mode === 'tiles' && (
        <div className="pointer-events-none absolute right-2 top-2 max-w-[95vw] rounded bg-black/50 px-2 py-1 font-mono text-[10px] text-lime-300">
          {debug}
        </div>
      )}

      {isTouch && (
        <div className={status === 'ready' && playing ? '' : 'hidden'}>
          <div
            ref={joyBaseRef}
            className="absolute bottom-8 left-6 flex h-32 w-32 items-center justify-center rounded-full bg-white/15 ring-2 ring-white/40 backdrop-blur-sm"
          >
            <div ref={joyKnobRef} className="h-14 w-14 rounded-full bg-white/60 shadow-lg" />
          </div>
          <div className="absolute bottom-8 right-6 flex flex-col items-end gap-3">
            <button
              ref={sprintRef}
              className="h-14 w-14 rounded-full bg-white/20 text-xs font-bold text-white ring-2 ring-white/40 backdrop-blur-sm active:bg-white/40"
            >
              Sprint
            </button>
            <button
              ref={jumpRef}
              className="h-16 w-16 rounded-full bg-white/25 text-sm font-bold text-white ring-2 ring-white/50 backdrop-blur-sm active:bg-white/45"
            >
              Jump
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
