import * as THREE from 'three';

export type Remote = { id: string; name: string; x: number; y: number; z: number; yaw: number };

function presenceUrl(): string {
  const base = (window as any).__ROUTE_PATH__ as string;
  return base.replace(/\/zoomass$/, '/zoomass-presence');
}

export function selfId(): string {
  const key = 'zoomass-player-id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    localStorage.setItem(key, id);
  }
  return id;
}

function hueFor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

function nameSprite(name: string, color: THREE.Color): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.roundRect(4, 8, 248, 48, 12);
  ctx.fill();
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = `#${color.getHexString()}`;
  ctx.fillText(name, 128, 33, 232);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.renderOrder = 999;
  return sprite;
}

type Avatar = {
  group: THREE.Group;
  label: THREE.Sprite;
  target: THREE.Vector3;
  targetYaw: number;
  name: string;
  lastSeen: number;
};

/**
 * Renders and syncs other players. `unit` is world units per metre so the same
 * avatar sizing works in photorealistic (1) and OSM fallback (0.5) modes.
 */
export class Multiplayer {
  private avatars = new Map<string, Avatar>();
  private root = new THREE.Group();
  private timer = 0;
  private inFlight = false;
  private disposed = false;

  constructor(
    private scene: THREE.Scene,
    private channel: string,
    private id: string,
    private name: string,
    private unit: number,
    private onCount: (n: number) => void,
  ) {
    this.root.frustumCulled = false;
    scene.add(this.root);
  }

  setName(name: string) {
    this.name = name;
  }

  start(getState: () => { x: number; y: number; z: number; yaw: number; eye: number }) {
    const post = async (leaving = false) => {
      if (this.inFlight || this.disposed) return;
      this.inFlight = true;
      try {
        const s = getState();
        const res = await fetch(presenceUrl(), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: this.id,
            name: this.name,
            campus: this.channel,
            x: s.x,
            y: s.y - s.eye,
            z: s.z,
            yaw: s.yaw,
            leaving,
          }),
          keepalive: leaving,
        });
        if (!res.ok) throw new Error(`presence ${res.status}`);
        const data = (await res.json()) as { players: Remote[] };
        if (!leaving) this.sync(data.players ?? []);
      } catch (e) {
        console.warn('presence sync failed', e);
      } finally {
        this.inFlight = false;
      }
    };
    void post();
    this.timer = window.setInterval(post, 250);
    const onLeave = () => void post(true);
    window.addEventListener('pagehide', onLeave);
    return () => {
      this.disposed = true;
      window.clearInterval(this.timer);
      window.removeEventListener('pagehide', onLeave);
      onLeave();
      for (const [, a] of this.avatars) this.root.remove(a.group);
      this.avatars.clear();
      this.scene.remove(this.root);
    };
  }

  private make(p: Remote): Avatar {
    const color = new THREE.Color().setHSL(hueFor(p.id) / 360, 0.65, 0.55);
    const u = this.unit;
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35 * u, 0.9 * u, 6, 12),
      new THREE.MeshStandardMaterial({ color, roughness: 0.6 }),
    );
    body.position.y = 0.95 * u;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.26 * u, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0xf3e3d2, roughness: 0.7 }),
    );
    head.position.y = 1.68 * u;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.09 * u, 0.24 * u, 10),
      new THREE.MeshStandardMaterial({ color }),
    );
    nose.position.set(0, 1.68 * u, -0.28 * u);
    nose.rotation.x = -Math.PI / 2;
    const label = nameSprite(p.name, color);
    label.position.y = 2.35 * u;
    label.scale.set(2.6 * u, 0.65 * u, 1);
    group.add(body, head, nose, label);
    this.root.add(group);
    return {
      group,
      label,
      name: p.name,
      target: new THREE.Vector3(p.x, p.y, p.z),
      targetYaw: p.yaw,
      lastSeen: performance.now(),
    };
  }

  private sync(players: Remote[]) {
    const seen = new Set<string>();
    for (const p of players) {
      seen.add(p.id);
      let a = this.avatars.get(p.id);
      if (!a) {
        a = this.make(p);
        a.group.position.set(p.x, p.y, p.z);
        this.avatars.set(p.id, a);
      }
      if (a.name !== p.name) {
        a.group.remove(a.label);
        a.label.material.map?.dispose();
        a.label.material.dispose();
        const color = new THREE.Color().setHSL(hueFor(p.id) / 360, 0.65, 0.55);
        const label = nameSprite(p.name, color);
        label.position.y = 2.35 * this.unit;
        label.scale.set(2.6 * this.unit, 0.65 * this.unit, 1);
        a.group.add(label);
        a.label = label;
        a.name = p.name;
      }
      a.target.set(p.x, p.y, p.z);
      a.targetYaw = p.yaw;
      a.lastSeen = performance.now();
    }
    for (const [id, a] of this.avatars) {
      if (seen.has(id)) continue;
      this.root.remove(a.group);
      a.label.material.map?.dispose();
      this.avatars.delete(id);
    }
    this.onCount(this.avatars.size);
  }

  update(dt: number) {
    const k = Math.min(1, dt * 8);
    for (const [, a] of this.avatars) {
      a.group.position.lerp(a.target, k);
      let d = a.targetYaw - a.group.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      a.group.rotation.y += d * k;
    }
  }
}
