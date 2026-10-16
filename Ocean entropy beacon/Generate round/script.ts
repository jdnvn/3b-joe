import { Database } from "bun:sqlite";
import { createHash, randomBytes, generateKeyPairSync, sign, createPrivateKey } from "node:crypto";

const STATIONS = ["41001", "41002", "44011", "46059", "51001"];
const GENESIS = "0".repeat(64);

type Frame = { station: string; sha256: string; bytes: number };

// Cameras are fetched in parallel so one slow station cannot push the step past its timeout.
const results = await Promise.all(
  STATIONS.map(async (station): Promise<Frame | null> => {
    try {
      const res = await fetch(`https://www.ndbc.noaa.gov/buoycam.php?station=${station}`, {
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        console.error(`station ${station} returned HTTP ${res.status}`);
        return null;
      }
      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.length < 1000) {
        console.error(`station ${station} returned only ${buf.length} bytes`);
        return null;
      }
      return { station, sha256: createHash("sha256").update(buf).digest("hex"), bytes: buf.length };
    } catch (err) {
      console.error(`station ${station} failed: ${err}`);
      return null;
    }
  }),
);
const frames = results.filter((f): f is Frame => f !== null);

if (frames.length < 2) {
  console.error(`only ${frames.length} of ${STATIONS.length} ocean cameras reachable; refusing to emit a round`);
  process.exit(1);
}

const db = new Database("/storage/beacon/beacon.db", { create: true });
db.exec(`
  CREATE TABLE IF NOT EXISTS rounds (
    round INTEGER PRIMARY KEY,
    timestamp TEXT NOT NULL,
    prev_output TEXT NOT NULL,
    local_entropy TEXT NOT NULL,
    frames TEXT NOT NULL,
    randomness TEXT NOT NULL,
    signature TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS keys (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    public_pem TEXT NOT NULL,
    private_pem TEXT NOT NULL
  );
`);

let keyRow = db.query("SELECT public_pem, private_pem FROM keys WHERE id = 1").get() as
  | { public_pem: string; private_pem: string }
  | null;
if (!keyRow) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  keyRow = {
    public_pem: publicKey.export({ type: "spki", format: "pem" }).toString(),
    private_pem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  };
  db.query("INSERT INTO keys (id, public_pem, private_pem) VALUES (1, ?, ?)").run(
    keyRow.public_pem,
    keyRow.private_pem,
  );
}

const last = db.query("SELECT round, randomness FROM rounds ORDER BY round DESC LIMIT 1").get() as
  | { round: number; randomness: string }
  | null;
const round = (last?.round ?? 0) + 1;
const prevOutput = last?.randomness ?? GENESIS;
const timestamp = new Date().toISOString();
const localEntropy = randomBytes(32).toString("hex");

// randomness = SHA-256 over the canonical round message; fully recomputable from published fields.
const message = [
  "ocean-entropy-beacon-v1",
  String(round),
  timestamp,
  prevOutput,
  localEntropy,
  ...frames.map((f) => `${f.station}:${f.sha256}`),
].join("|");
const randomness = createHash("sha256").update(message).digest("hex");
const signature = sign(null, Buffer.from(`${message}|${randomness}`), createPrivateKey(keyRow.private_pem)).toString(
  "hex",
);

db.query(
  "INSERT INTO rounds (round, timestamp, prev_output, local_entropy, frames, randomness, signature) VALUES (?, ?, ?, ?, ?, ?, ?)",
).run(round, timestamp, prevOutput, localEntropy, JSON.stringify(frames), randomness, signature);

console.log(
  JSON.stringify({ round, timestamp, prevOutput, localEntropy, frames, randomness, signature }, null, 2),
);
