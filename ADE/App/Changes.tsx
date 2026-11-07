import { useEffect, useState } from "react";
import { api, type Diff } from "./api";

function lineClass(line: string) {
  if (line.startsWith("+++") || line.startsWith("---")) return "text-neutral-400";
  if (line.startsWith("+")) return "bg-emerald-950/60 text-emerald-300";
  if (line.startsWith("-")) return "bg-red-950/60 text-red-300";
  if (line.startsWith("@@")) return "text-sky-500";
  if (line.startsWith("diff ")) return "mt-4 border-t border-neutral-800 pt-2 text-neutral-200";
  return "text-neutral-500";
}

export function Changes({ id, runId }: { id: string; runId: string }) {
  const [diff, setDiff] = useState<Diff>();
  const [error, setError] = useState<string>();
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(undefined);
    api.diff(id).then(
      (d) => !cancelled && setDiff(d),
      (e) => !cancelled && setError(e.message),
    );
    return () => {
      cancelled = true;
    };
  }, [id, runId, nonce]);

  if (error) return <div className="p-6 text-red-400">{error}</div>;
  if (!diff) return <div className="p-6 text-neutral-600">reading worktree…</div>;
  if (diff.error) return <div className="p-6 text-neutral-600">{diff.error}</div>;

  return (
    <div className="min-h-0 flex-1 overflow-auto px-6 py-4">
      <div className="mb-3 flex items-center gap-3 text-neutral-500">
        <span>
          {diff.branch} vs {diff.base.slice(0, 8)}
        </span>
        <button onClick={() => setNonce(nonce + 1)} className="text-neutral-400 hover:text-neutral-100">
          refresh
        </button>
      </div>
      {diff.log && <pre className="mb-3 text-amber-300/80">{diff.log}</pre>}
      <pre className="mb-3 text-neutral-400">{diff.stat || "no changes"}</pre>
      {diff.untracked && <pre className="mb-3 text-neutral-500">untracked:{"\n" + diff.untracked}</pre>}
      <pre className="text-[12px] leading-5">
        {diff.patch.split("\n").map((line, i) => (
          <div key={i} className={lineClass(line)}>
            {line || " "}
          </div>
        ))}
      </pre>
      {diff.truncated && <div className="mt-2 text-neutral-600">… diff truncated; see the branch for the rest</div>}
    </div>
  );
}
