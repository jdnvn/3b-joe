// Presence exchange for the multiplayer game: each client POSTs its own state
// and gets back everyone else in the same campus who reported in recently.
import { Database } from 'bun:sqlite';

const STALE_MS = 6000;

const raw = await new Response(Bun.stdin.stream()).text();
const sep = raw.indexOf('\r\n\r\n');
const head = sep === -1 ? raw : raw.slice(0, sep);
const bodyText = sep === -1 ? '' : raw.slice(sep + 4);
const authedEmail =
  head.match(/^x-3b-authenticated-email:\s*(.+)$/im)?.[1]?.trim().toLowerCase() ?? '';

function respond(status: number, payload: unknown): never {
  const body = JSON.stringify(payload);
  process.stdout.write(
    `HTTP/1.1 ${status} ${status === 200 ? 'OK' : 'Error'}\r\n` +
      'content-type: application/json\r\n' +
      `content-length: ${Buffer.byteLength(body)}\r\n` +
      'cache-control: no-store\r\n\r\n' +
      body,
  );
  process.exit(0);
}

type Report = {
  id?: string;
  name?: string;
  campus?: string;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  leaving?: boolean;
};

let report: Report;
try {
  report = JSON.parse(bodyText || '{}');
} catch {
  respond(400, { error: 'invalid JSON body' });
}

const id = String(report.id ?? '').slice(0, 64);
if (!id) respond(400, { error: 'id is required' });
const campus = String(report.campus ?? 'umass').slice(0, 64);
const fallbackName = authedEmail ? authedEmail.split('@')[0] : 'Minuteman';
const name = (String(report.name ?? '').trim() || fallbackName).slice(0, 24);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const db = new Database('/storage/zoomass_presence/presence.sqlite', { create: true });
db.exec('PRAGMA journal_mode = WAL');
db.exec(
  `CREATE TABLE IF NOT EXISTS players (
     id TEXT PRIMARY KEY,
     campus TEXT NOT NULL,
     name TEXT NOT NULL,
     x REAL NOT NULL, y REAL NOT NULL, z REAL NOT NULL, yaw REAL NOT NULL,
     seen INTEGER NOT NULL
   )`,
);

const now = Date.now();
db.run('DELETE FROM players WHERE seen < ?', [now - 60000]);

if (report.leaving) {
  db.run('DELETE FROM players WHERE id = ?', [id]);
} else {
  db.run(
    `INSERT INTO players (id, campus, name, x, y, z, yaw, seen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       campus = excluded.campus, name = excluded.name,
       x = excluded.x, y = excluded.y, z = excluded.z, yaw = excluded.yaw,
       seen = excluded.seen`,
    [id, campus, name, num(report.x), num(report.y), num(report.z), num(report.yaw), now],
  );
}

const others = db
  .query(
    `SELECT id, name, x, y, z, yaw, seen FROM players
      WHERE campus = ? AND id != ? AND seen > ?
      ORDER BY seen DESC LIMIT 32`,
  )
  .all(campus, id, now - STALE_MS) as Array<{
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  seen: number;
}>;

db.close();

respond(200, {
  now,
  you: { id, name },
  players: others.map((p) => ({ ...p, age: now - p.seen })),
});
