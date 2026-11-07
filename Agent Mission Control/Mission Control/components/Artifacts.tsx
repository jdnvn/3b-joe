import { useEffect, useMemo, useState } from "react";
import { getState } from "../lib/api";
import { bytes, dateTime } from "../lib/format";
import type { Artifact, Review } from "../lib/types";
import type { TaskData } from "../lib/useMission";
import { Empty, SectionTitle } from "./ui";

type Loaded = { content: string; truncated: boolean };

const VERDICT: Record<string, string> = { approve: "text-go border-go/40", request_changes: "text-warn border-warn/40", reject: "text-stop border-stop/40" };

export function Artifacts({
  task,
  selected,
  onSelect,
  agentFilter,
  onClearAgent,
}: {
  task: TaskData;
  selected: string;
  onSelect: (id: string) => void;
  agentFilter: string;
  onClearAgent: () => void;
}) {
  const state = task.state;
  const all = state?.artifacts ?? [];
  const list = useMemo(() => [...all].filter((a) => !agentFilter || a.agentId === agentFilter).reverse(), [all, agentFilter]);
  const art = all.find((a) => a.id === selected) ?? list[0];
  const [cache, setCache] = useState<Record<string, Loaded | { error: string }>>({});
  const name = (id: string) => state?.agents[id]?.name ?? id;
  const delivered = new Set((state?.finals ?? []).flatMap((f) => f.artifactIds));

  useEffect(() => {
    if (!art || cache[art.id]) return;
    let cancelled = false;
    getState<{ content: string; truncated: boolean }>({ view: "artifact", taskId: task.spec.id, artifactId: art.id })
      .then((r) => !cancelled && setCache((c) => ({ ...c, [art.id]: { content: r.content, truncated: r.truncated } })))
      .catch((e) => !cancelled && setCache((c) => ({ ...c, [art.id]: { error: e instanceof Error ? e.message : String(e) } })));
    return () => {
      cancelled = true;
    };
  }, [art?.id]);

  if (all.length === 0) return <div className="p-5"><Empty>No artifacts yet. Agents hand off work as patch or document artifacts; nothing is shared through a common checkout.</Empty></div>;

  return (
    <div className="grid min-h-0 gap-5 p-5 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div>
        <SectionTitle right={agentFilter ? <button type="button" className="text-xs text-signal" onClick={onClearAgent}>{name(agentFilter)} ✕</button> : undefined}>Artifacts</SectionTitle>
        {list.length === 0 && <p className="text-xs text-faint">This agent has not produced artifacts.</p>}
        <ul className="space-y-1.5">
          {list.map((a) => {
            const reviews = (state?.reviews ?? []).filter((r) => r.artifactId === a.id);
            const last = reviews.at(-1);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onSelect(a.id)}
                  className={`block w-full rounded-[3px] border p-2 text-left ${art?.id === a.id ? "border-signal bg-raised" : "border-line bg-panel hover:border-line-strong"}`}
                >
                  <div className="flex items-center gap-2 font-mono text-[10.5px]">
                    <span className="rounded-[2px] bg-void px-1 uppercase text-signal">{a.kind}</span>
                    <span className="text-faint">{a.id}</span>
                    {delivered.has(a.id) && <span className="text-go">delivered</span>}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[13px]">{a.title}</div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-[10.5px] text-faint">
                    <span>{name(a.agentId)}</span>
                    <span>{bytes(a.bytes)}</span>
                    {last && <span className={VERDICT[last.verdict]?.split(" ")[0]}>{last.verdict.replace("_", " ")}</span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {art && <ArtifactDetail art={art} loaded={cache[art.id]} reviews={(state?.reviews ?? []).filter((r) => r.artifactId === art.id)} name={name} delivered={delivered.has(art.id)} />}
    </div>
  );
}

function ArtifactDetail({ art, loaded, reviews, name, delivered }: { art: Artifact; loaded?: Loaded | { error: string }; reviews: Review[]; name: (id: string) => string; delivered: boolean }) {
  const content = loaded && "content" in loaded ? loaded.content : null;
  const download = () => {
    if (!content) return;
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${art.id}.${art.kind === "patch" ? "patch" : "md"}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="min-w-0 space-y-4">
      <div className="panel corner p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[11px] text-faint">
              {art.id} · {art.kind} · by {name(art.agentId)} · {dateTime(art.createdAt)} · {bytes(art.bytes)}
              {art.basedOn.length > 0 && ` · based on ${art.basedOn.join(", ")}`}
            </div>
            <h2 className="mt-1 font-display text-lg font-semibold tracking-wide">{art.title}</h2>
            <p className="mt-1 whitespace-pre-wrap text-[13px] text-dim">{art.description}</p>
            {art.files.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {art.files.map((f) => (
                  <span key={f} className="rounded-[2px] bg-void px-1.5 font-mono text-[11px] text-dim">
                    {f}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn" disabled={!content} onClick={() => content && navigator.clipboard?.writeText(content)}>
              Copy
            </button>
            <button type="button" className="btn" disabled={!content} onClick={download}>
              Download
            </button>
          </div>
        </div>
        {art.kind === "patch" && (
          <p className="mt-3 font-mono text-[11px] text-faint">
            Apply locally with <span className="text-dim">git apply --3way {art.id}.patch</span>. Nothing was pushed or merged anywhere{delivered ? "; this patch is part of the final delivery" : ""}.
          </p>
        )}
      </div>

      {reviews.length > 0 && (
        <div className="space-y-2">
          <SectionTitle>Reviews</SectionTitle>
          {reviews.map((r) => (
            <div key={r.id} className={`rounded-[3px] border bg-panel p-3 ${VERDICT[r.verdict] ?? "border-line"}`}>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="font-semibold uppercase">{r.verdict.replace("_", " ")}</span>
                <span className="text-faint">by {name(r.reviewerId)}</span>
                <span className={r.evidenceVerified ? "text-go" : "text-warn"}>{r.evidenceVerified ? "✓ test evidence verified" : "no verified test evidence"}</span>
                <span className="ml-auto text-faint">{dateTime(r.at)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-[13px] text-ink/90">{r.summary}</p>
              {r.findings.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {r.findings.map((f, i) => (
                    <li key={i} className="text-[12.5px] text-dim">
                      <span className="mr-1.5 font-mono text-[10.5px] uppercase text-limit">{f.severity}</span>
                      {f.detail}
                    </li>
                  ))}
                </ul>
              )}
              {r.evidenceNote && <p className="mt-1.5 font-mono text-[11px] text-faint">{r.evidenceNote}</p>}
            </div>
          ))}
        </div>
      )}

      <div>
        <SectionTitle>{art.kind === "patch" ? "Diff" : "Document"}</SectionTitle>
        {!loaded ? (
          <Empty>Loading…</Empty>
        ) : "error" in loaded ? (
          <div className="rounded border border-stop/40 p-3 text-sm text-stop">{loaded.error}</div>
        ) : art.kind === "patch" ? (
          <Diff text={loaded.content} />
        ) : (
          <pre className="panel max-h-[70vh] overflow-auto whitespace-pre-wrap break-words p-4 font-sans text-[13.5px] leading-relaxed">{loaded.content}</pre>
        )}
      </div>
    </div>
  );
}

function Diff({ text }: { text: string }) {
  const files = useMemo(() => {
    const out: { name: string; lines: string[] }[] = [];
    for (const line of text.split("\n")) {
      if (line.startsWith("diff --git ")) out.push({ name: line.replace(/^diff --git a\/(.*?) b\/.*$/, "$1"), lines: [] });
      else if (!out.length) out.push({ name: "", lines: [line] });
      else out[out.length - 1]!.lines.push(line);
    }
    return out;
  }, [text]);
  return (
    <div className="space-y-3">
      {files.map((f, i) => {
        const add = f.lines.filter((l) => l.startsWith("+") && !l.startsWith("+++")).length;
        const del = f.lines.filter((l) => l.startsWith("-") && !l.startsWith("---")).length;
        return (
          <div key={i} className="panel overflow-hidden">
            {f.name && (
              <div className="flex items-center gap-3 border-b border-line bg-raised px-3 py-1.5 font-mono text-[12px]">
                <span className="text-ink">{f.name}</span>
                <span className="text-go">+{add}</span>
                <span className="text-stop">−{del}</span>
              </div>
            )}
            <pre className="max-h-[60vh] overflow-auto font-mono text-[12px] leading-[1.55]">
              {f.lines.map((l, j) => {
                const cls = l.startsWith("@@")
                  ? "bg-wait/10 text-wait"
                  : l.startsWith("+++") || l.startsWith("---") || l.startsWith("index ") || l.startsWith("new file") || l.startsWith("deleted file")
                    ? "text-faint"
                    : l.startsWith("+")
                      ? "bg-go/10 text-[#bbf7d0]"
                      : l.startsWith("-")
                        ? "bg-stop/10 text-[#fecaca]"
                        : "text-dim";
                return (
                  <div key={j} className={`px-3 ${cls}`}>
                    {l || " "}
                  </div>
                );
              })}
            </pre>
          </div>
        );
      })}
    </div>
  );
}
