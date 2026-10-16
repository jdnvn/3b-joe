import { Database } from "bun:sqlite";

// ---- parse the incoming HTTP request from stdin ----------------------------
const raw = await Bun.stdin.text();
// Find the header/body boundary, tolerating both CRLF and LF line endings.
let sepIdx = raw.indexOf("\r\n\r\n");
let sepLen = 4;
if (sepIdx === -1) {
  sepIdx = raw.indexOf("\n\n");
  sepLen = 2;
}
const head = sepIdx === -1 ? raw : raw.slice(0, sepIdx);
const body = sepIdx === -1 ? "" : raw.slice(sepIdx + sepLen);
const requestLine = head.split(/\r?\n/)[0] ?? "";
const [method = "GET"] = requestLine.split(" ");

function json(status: number, obj: unknown): never {
  const payload = JSON.stringify(obj);
  process.stdout.write(
    [
      `HTTP/1.1 ${status} ${status === 200 ? "OK" : "Error"}`,
      "Content-Type: application/json; charset=utf-8",
      "Cache-Control: no-store",
      `Content-Length: ${Buffer.byteLength(payload)}`,
      "",
      payload,
    ].join("\r\n"),
  );
  process.exit(0);
}

if (method !== "POST") {
  json(405, { error: "method not allowed" });
}

let req: any;
try {
  req = JSON.parse(body || "{}");
} catch {
  json(400, { error: "invalid json body" });
}

const action: string = req.action;
const room: string = String(req.room ?? "").trim();
const peer: string = String(req.peer ?? "").trim();
if (!action || !room || !peer) {
  json(400, { error: "action, room and peer are required" });
}

const STALE_MS = 15_000;

// ---- database --------------------------------------------------------------
const db = new Database("/storage/webrtc/signal.sqlite", { create: true });
db.exec("PRAGMA journal_mode = WAL;");
db.exec(`CREATE TABLE IF NOT EXISTS presence (
  room TEXT NOT NULL,
  peer TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  joined_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  PRIMARY KEY (room, peer)
);`);
// add the name column to pre-existing databases
try {
  db.exec("ALTER TABLE presence ADD COLUMN name TEXT NOT NULL DEFAULT ''");
} catch {
  /* column already exists */
}

const name: string = String(req.name ?? "").trim().slice(0, 40);
db.exec(`CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL,
  sender TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  ts INTEGER NOT NULL
);`);

const now = Date.now();
const cutoff = now - STALE_MS;

// drop stale presence so refreshed tabs can rejoin a full room
db.run("DELETE FROM presence WHERE last_seen < ?", [cutoff]);

function activePeers(): { peer: string; name: string; joined_at: number }[] {
  return db
    .query("SELECT peer, name, joined_at FROM presence WHERE room = ? ORDER BY joined_at ASC")
    .all(room) as any[];
}

const peerList = (peers: { peer: string; name: string }[]) =>
  peers.map((p) => ({ peer: p.peer, name: p.name }));

if (action === "peek") {
  // Read-only presence check used by the waiting room — does NOT join the room.
  const peers = activePeers();
  json(200, { ok: true, count: peers.length, peers: peerList(peers) });
}

if (action === "join") {
  const existing = activePeers();
  const already = existing.find((p) => p.peer === peer);
  if (!already && existing.length >= 2) {
    json(200, { ok: false, full: true });
  }
  db.run(
    "INSERT INTO presence (room, peer, name, joined_at, last_seen) VALUES (?, ?, ?, ?, ?) " +
      "ON CONFLICT(room, peer) DO UPDATE SET last_seen = excluded.last_seen, name = excluded.name",
    [room, peer, name, now, now],
  );
  const peers = activePeers();
  const role = peers.length > 0 && peers[0].peer === peer ? "caller" : "callee";
  json(200, {
    ok: true,
    full: false,
    role,
    peers: peerList(peers),
  });
}

if (action === "poll") {
  db.run("UPDATE presence SET last_seen = ?, name = COALESCE(NULLIF(?, ''), name) WHERE room = ? AND peer = ?", [now, name, room, peer]);
  const since = Number(req.since ?? 0) || 0;
  const msgs = db
    .query(
      "SELECT id, sender, kind, payload, ts FROM messages " +
        "WHERE room = ? AND sender != ? AND id > ? ORDER BY id ASC LIMIT 200",
    )
    .all(room, peer, since) as any[];
  // prune old messages opportunistically
  db.run("DELETE FROM messages WHERE ts < ?", [now - 60_000]);
  const peers = activePeers();
  json(200, {
    ok: true,
    messages: msgs.map((m) => ({
      id: m.id,
      sender: m.sender,
      kind: m.kind,
      payload: JSON.parse(m.payload),
      ts: m.ts,
    })),
    peers: peerList(peers),
  });
}

if (action === "send") {
  db.run("UPDATE presence SET last_seen = ? WHERE room = ? AND peer = ?", [now, room, peer]);
  const kind = String(req.kind ?? "");
  if (!kind) json(400, { error: "kind required" });
  const info = db.run("INSERT INTO messages (room, sender, kind, payload, ts) VALUES (?, ?, ?, ?, ?)", [
    room,
    peer,
    kind,
    JSON.stringify(req.payload ?? null),
    now,
  ]);
  json(200, { ok: true, id: Number(info.lastInsertRowid) });
}

if (action === "leave") {
  db.run("DELETE FROM presence WHERE room = ? AND peer = ?", [room, peer]);
  db.run("INSERT INTO messages (room, sender, kind, payload, ts) VALUES (?, ?, ?, ?, ?)", [
    room,
    peer,
    "bye",
    "null",
    now,
  ]);
  json(200, { ok: true });
}

json(400, { error: "unknown action" });
