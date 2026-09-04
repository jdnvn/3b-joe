// Fetches real campus geometry (building footprints, 3D building parts, roads,
// walkways, water, athletic fields) around any lat/lon from OpenStreetMap's
// Overpass API, projected to game coordinates (1 unit = 2 m, origin at the
// campus center, north = -z). Cached in localStorage per campus.

export interface OsmBuilding {
  n: string | null; // name
  l: number | null; // building:levels
  h: number | null; // height (meters, absolute top)
  mh: number; // min_height (meters) — e.g. the underside of a bridge section
  b: string; // building / building:part type tag
  part: boolean; // true for building:part elements (3D massing)
  p: [number, number][]; // footprint polygon [x, z]
}

export interface OsmWay {
  p: [number, number][];
}

export interface CampusData {
  buildings: OsmBuilding[];
  water: OsmWay[];
  roads: OsmWay[];
  paths: OsmWay[];
  pitches: OsmWay[];
}

export interface Center {
  lat: number;
  lon: number;
}

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

// ~±1.1 km north-south, ~±1.1 km east-west around the campus center
const DLAT = 0.0099;
function dlon(lat: number): number {
  return 0.0099 / Math.cos((lat * Math.PI) / 180);
}

function buildQuery(c: Center): string {
  const bbox = `${(c.lat - DLAT).toFixed(5)},${(c.lon - dlon(c.lat)).toFixed(5)},${(c.lat + DLAT).toFixed(5)},${(c.lon + dlon(c.lat)).toFixed(5)}`;
  return `
[out:json][timeout:120];
(
  way["building"](${bbox});
  rel["building"](${bbox});
  way["building:part"](${bbox});
  rel["building:part"](${bbox});
  way["natural"="water"](${bbox});
  way["highway"](${bbox});
  way["leisure"="pitch"](${bbox});
);
out geom tags;
`;
}

function makeToXZ(origin: Center) {
  const mPerLon = 111320 * Math.cos((origin.lat * Math.PI) / 180);
  return (lat: number, lon: number): [number, number] => [
    +(((lon - origin.lon) * mPerLon) / 2).toFixed(1),
    +((-(lat - origin.lat) * 111320) / 2).toFixed(1),
  ];
}

type ToXZ = ReturnType<typeof makeToXZ>;

// Stitch a multipolygon relation's outer way segments into closed rings.
function stitchOuters(members: any[], toXZ: ToXZ): [number, number][][] {
  const segs: { lat: number; lon: number }[][] = [];
  for (const m of members || []) {
    if (m.type === 'way' && (m.role === 'outer' || !m.role) && m.geometry) {
      segs.push(m.geometry.slice());
    }
  }
  const key = (g: { lat: number; lon: number }) => `${g.lat.toFixed(6)},${g.lon.toFixed(6)}`;
  const rings: { lat: number; lon: number }[][] = [];
  while (segs.length) {
    const ring = segs.shift()!.slice();
    let closed = key(ring[0]) === key(ring[ring.length - 1]);
    let guard = 0;
    while (!closed && guard++ < 200) {
      const end = key(ring[ring.length - 1]);
      let found = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (key(s[0]) === end) {
          ring.push(...s.slice(1));
          segs.splice(i, 1);
          found = true;
          break;
        }
        if (key(s[s.length - 1]) === end) {
          ring.push(...s.slice(0, -1).reverse());
          segs.splice(i, 1);
          found = true;
          break;
        }
      }
      if (!found) break;
      closed = key(ring[0]) === key(ring[ring.length - 1]);
    }
    if (ring.length >= 4) rings.push(ring);
  }
  return rings.map((r) => r.map((g) => toXZ(g.lat, g.lon)));
}

function pushBuilding(out: CampusData, t: any, pts: [number, number][], part: boolean) {
  if (pts.length < 4) return;
  out.buildings.push({
    n: t.name || null,
    l: parseFloat(t['building:levels']) || null,
    h: parseFloat(t.height) || null,
    mh: parseFloat(t.min_height) || (parseFloat(t['building:min_level']) || 0) * 3.5,
    b: t.building || t['building:part'] || 'yes',
    part,
    p: pts,
  });
}

function parseOverpass(data: any, toXZ: ToXZ): CampusData {
  const out: CampusData = { buildings: [], water: [], roads: [], paths: [], pitches: [] };
  for (const el of data.elements as any[]) {
    const t = el.tags || {};
    const isBuilding = t.building || t['building:part'];
    if (el.type === 'relation' && isBuilding) {
      for (const ring of stitchOuters(el.members, toXZ)) {
        pushBuilding(out, t, ring, !!t['building:part'] && !t.building);
      }
      continue;
    }
    if (!el.geometry) continue;
    const pts = el.geometry.map((g: any) => toXZ(g.lat, g.lon)) as [number, number][];
    if (isBuilding) {
      pushBuilding(out, t, pts, !!t['building:part'] && !t.building);
    } else if (t.natural === 'water') {
      out.water.push({ p: pts });
    } else if (t.leisure === 'pitch') {
      out.pitches.push({ p: pts });
    } else if (t.highway) {
      if (
        ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service'].includes(
          t.highway,
        )
      ) {
        out.roads.push({ p: pts });
      } else if (['footway', 'path', 'pedestrian', 'cycleway', 'steps'].includes(t.highway)) {
        out.paths.push({ p: pts });
      }
    }
  }
  return out;
}

export async function fetchCampus(center: Center): Promise<CampusData> {
  const cacheKey = `zoomass-campus-v3-${center.lat.toFixed(4)},${center.lon.toFixed(4)}`;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch {
    // ignore storage errors
  }

  const toXZ = makeToXZ(center);
  let lastError: unknown = null;
  for (const ep of ENDPOINTS) {
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(buildQuery(center)),
      });
      if (!res.ok) {
        lastError = new Error(`${ep}: HTTP ${res.status}`);
        continue;
      }
      const data = parseOverpass(await res.json(), toXZ);
      if (data.buildings.length < 3) {
        lastError = new Error(`${ep}: suspiciously little data`);
        continue;
      }
      try {
        localStorage.setItem(cacheKey, JSON.stringify(data));
      } catch {
        // cache is best-effort
      }
      return data;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error('All Overpass endpoints failed');
}
