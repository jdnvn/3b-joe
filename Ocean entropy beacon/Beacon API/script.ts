import { Database } from "bun:sqlite";

function respond(status: number, statusText: string, body: unknown) {
  const json = JSON.stringify(body, null, 2);
  process.stdout.write(
    `HTTP/1.1 ${status} ${statusText}\r\ncontent-type: application/json\r\naccess-control-allow-origin: *\r\ncontent-length: ${Buffer.byteLength(json)}\r\n\r\n${json}`,
  );
}

type Row = {
  round: number;
  timestamp: string;
  prev_output: string;
  local_entropy: string;
  frames: string;
  randomness: string;
  signature: string;
};

function toRound(r: Row) {
  return {
    round: r.round,
    timestamp: r.timestamp,
    prevOutput: r.prev_output,
    localEntropy: r.local_entropy,
    frames: JSON.parse(r.frames),
    randomness: r.randomness,
    signature: r.signature,
    signedMessage: [
      "ocean-entropy-beacon-v1",
      String(r.round),
      r.timestamp,
      r.prev_output,
      r.local_entropy,
      ...JSON.parse(r.frames).map((f: { station: string; sha256: string }) => `${f.station}:${f.sha256}`),
      r.randomness,
    ].join("|"),
  };
}

const requestLine = (await Bun.stdin.text()).split("\r\n")[0] ?? "";
const target = requestLine.split(" ")[1] ?? "/";
const url = new URL(target, "http://localhost");

let db: Database;
try {
  db = new Database("/storage/beacon/beacon.db", { readonly: true });
} catch {
  respond(503, "Service Unavailable", { error: "beacon has not generated any rounds yet" });
  process.exit(0);
}

const keyRow = db.query("SELECT public_pem FROM keys WHERE id = 1").get() as { public_pem: string } | null;
const publicKey = keyRow?.public_pem ?? null;

const roundParam = url.searchParams.get("round");
const limitParam = url.searchParams.get("limit");

if (roundParam !== null) {
  const row = db.query("SELECT * FROM rounds WHERE round = ?").get(Number(roundParam)) as Row | null;
  if (!row) respond(404, "Not Found", { error: `round ${roundParam} not found` });
  else respond(200, "OK", { publicKey, ...toRound(row) });
} else if (limitParam !== null) {
  const limit = Math.min(Math.max(Number(limitParam) || 10, 1), 100);
  const rows = db.query("SELECT * FROM rounds ORDER BY round DESC LIMIT ?").all(limit) as Row[];
  respond(200, "OK", { publicKey, rounds: rows.map(toRound) });
} else {
  const row = db.query("SELECT * FROM rounds ORDER BY round DESC LIMIT 1").get() as Row | null;
  if (!row) respond(404, "Not Found", { error: "no rounds yet" });
  else respond(200, "OK", { publicKey, ...toRound(row) });
}
