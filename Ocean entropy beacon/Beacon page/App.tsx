import { useEffect, useState } from "react";

type Frame = { station: string; sha256: string; bytes: number };
type Round = {
  round: number;
  timestamp: string;
  prevOutput: string;
  localEntropy: string;
  frames: Frame[];
  randomness: string;
  signature: string;
};

const base = (window.__ROUTE_PATH__ ?? "").replace(/\/beacon$/, "");
const API = `${base}/api/beacon`;

const STATION_INFO: Record<string, string> = {
  "41001": "Atlantic — E of Cape Hatteras",
  "41002": "Atlantic — S of Cape Hatteras",
  "44011": "Atlantic — Georges Bank",
  "46059": "Pacific — W of California",
  "51001": "Pacific — NW of Kauai",
};

function Mono({ value }: { value: string }) {
  return <span className="font-mono text-xs break-all text-slate-300">{value}</span>;
}

export default function App() {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Ocean Entropy Beacon";
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`${API}?limit=20`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? `HTTP ${res.status}`);
          return;
        }
        setPublicKey(data.publicKey);
        setRounds(data.rounds ?? []);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(String(e));
      }
    };
    load();
    const t = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  const latest = rounds[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <header className="mb-10">
          <p className="text-xs uppercase tracking-[0.3em] text-cyan-400">Physical randomness beacon</p>
          <h1 className="mt-2 text-3xl font-semibold">Ocean Entropy Beacon</h1>
          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            Every round mixes live frames from five independent NOAA ocean buoy cameras with a published
            CSPRNG contribution and the previous round's output. SHA-256 conditioned, hash-chained, and
            Ed25519-signed — every round is fully recomputable from the published data.
          </p>
        </header>

        {error && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
            {error}
          </div>
        )}

        {latest && (
          <section className="rounded-xl border border-cyan-500/30 bg-slate-900 p-6 shadow-lg">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-medium text-cyan-300">Round {latest.round}</h2>
              <time className="text-xs text-slate-400">{new Date(latest.timestamp).toLocaleString()}</time>
            </div>
            <p className="mt-4 font-mono text-lg break-all leading-relaxed text-emerald-300">
              {latest.randomness}
            </p>
            <dl className="mt-6 space-y-3 text-sm">
              <div>
                <dt className="text-slate-400">Ocean frames</dt>
                <dd className="mt-1 space-y-1">
                  {latest.frames.map((f) => (
                    <div key={f.station} className="flex flex-col">
                      <span className="text-slate-200">
                        Station {f.station}
                        <span className="text-slate-500"> · {STATION_INFO[f.station] ?? "NOAA BuoyCAM"}</span>
                      </span>
                      <Mono value={f.sha256} />
                    </div>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Local entropy (published)</dt>
                <dd><Mono value={latest.localEntropy} /></dd>
              </div>
              <div>
                <dt className="text-slate-400">Previous output (chain)</dt>
                <dd><Mono value={latest.prevOutput} /></dd>
              </div>
              <div>
                <dt className="text-slate-400">Ed25519 signature</dt>
                <dd><Mono value={latest.signature} /></dd>
              </div>
            </dl>
          </section>
        )}

        {rounds.length > 1 && (
          <section className="mt-8">
            <h2 className="text-sm font-medium text-slate-400">Recent rounds</h2>
            <ul className="mt-3 divide-y divide-slate-800 rounded-lg border border-slate-800">
              {rounds.slice(1).map((r) => (
                <li key={r.round} className="flex items-center gap-4 px-4 py-2.5 text-sm">
                  <span className="w-16 shrink-0 text-slate-400">#{r.round}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-300">{r.randomness}</span>
                  <time className="shrink-0 text-xs text-slate-500">
                    {new Date(r.timestamp).toLocaleTimeString()}
                  </time>
                </li>
              ))}
            </ul>
          </section>
        )}

        {publicKey && (
          <section className="mt-8">
            <h2 className="text-sm font-medium text-slate-400">Beacon public key</h2>
            <pre className="mt-2 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900 p-4 font-mono text-xs text-slate-300">
              {publicKey}
            </pre>
          </section>
        )}

        <footer className="mt-10 text-xs text-slate-500">
          API: <code className="text-slate-400">GET {API}</code> · optional <code>?round=N</code> or{" "}
          <code>?limit=N</code>
        </footer>
      </div>
    </div>
  );
}

declare global {
  interface Window {
    __ROUTE_PATH__?: string;
  }
}
