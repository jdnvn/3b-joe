import { useState } from "react";
import { api, branchOf, type Session, type State } from "./api";
import { Changes } from "./Changes";
import { Transcript } from "./Transcript";
import { build } from "./events";
import { useTranscript } from "./useTranscript";

export const STATE_STYLE: Record<State, string> = {
  running: "bg-emerald-400 animate-pulse",
  success: "bg-neutral-500",
  failure: "bg-red-500",
  dead: "bg-red-500",
  gone: "bg-neutral-800 ring-1 ring-neutral-600",
};

export function SessionView({
  session,
  onChanged,
  onArchived,
}: {
  session: Session;
  onChanged: () => void;
  onArchived: () => void;
}) {
  const { events, status: polled, error } = useTranscript(session.id, session.runId);
  const status = polled ?? session.status;
  const running = status.state === "running";
  const [tab, setTab] = useState<"chat" | "changes">("chat");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const items = build(events);
  const prUrl = status.run?.pr_url || session.status.run?.pr_url;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(undefined);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const send = () => {
    const prompt = draft.trim();
    if (!prompt || running || busy) return;
    act(async () => {
      await api.send(session.id, prompt);
      setDraft("");
    });
  };

  const footer = (
    <>
      {running && <div className="animate-pulse text-emerald-400">▍</div>}
      {status.state === "dead" && (
        <pre className="whitespace-pre-wrap text-red-400">agent exited without finishing{status.log && `\n${status.log}`}</pre>
      )}
      {status.state === "gone" && <div className="text-neutral-600">this session’s devbox is gone</div>}
    </>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-3 border-b border-neutral-800 px-6 py-2.5">
        <span className={`h-2 w-2 shrink-0 rounded-full ${STATE_STYLE[status.state]}`} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-neutral-100">{session.title}</div>
          <div className="flex gap-2 truncate text-neutral-500">
            <span>{session.repo}</span>
            <span>·</span>
            <button
              title="Copy branch"
              onClick={() => navigator.clipboard.writeText(branchOf(session))}
              className="truncate hover:text-neutral-200"
            >
              {branchOf(session)}
            </button>
            <span>·</span>
            <span>
              {session.harness} {session.model.replace(/^.*\./, "")}
              {session.effort && ` ${session.effort}`}
            </span>
            {prUrl && (
              <>
                <span>·</span>
                <a href={prUrl} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline">
                  PR #{prUrl.split("/").pop()}
                </a>
              </>
            )}
          </div>
        </div>
        <nav className="flex gap-1">
          {(["chat", "changes"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-2 py-0.5 ${tab === t ? "bg-neutral-800 text-neutral-100" : "text-neutral-500 hover:text-neutral-200"}`}
            >
              {t}
            </button>
          ))}
        </nav>
        {running ? (
          <button
            disabled={busy}
            onClick={() => act(() => api.stop(session.id))}
            className="text-red-400 hover:text-red-300 disabled:opacity-50"
          >
            stop
          </button>
        ) : (
          <button
            disabled={busy}
            onClick={() => act(async () => {
              await api.archive(session.id);
              onArchived();
            })}
            className="text-neutral-500 hover:text-neutral-200 disabled:opacity-50"
          >
            archive
          </button>
        )}
      </header>

      {tab === "chat" ? (
        <Transcript items={items} footer={footer} />
      ) : (
        <Changes id={session.id} runId={session.runId} />
      )}

      {(error || actionError) && <div className="px-6 py-1 text-red-400">{actionError ?? error}</div>}

      <div className="border-t border-neutral-800 px-6 py-3">
        <div className="mx-auto flex max-w-4xl items-end gap-3">
          <span className="pb-1 text-emerald-500">›</span>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            disabled={status.state === "gone"}
            rows={Math.min(10, Math.max(1, draft.split("\n").length))}
            placeholder={running ? "agent is working…" : "follow up"}
            className="min-w-0 flex-1 resize-none bg-transparent py-1 text-neutral-100 outline-none placeholder:text-neutral-700"
          />
        </div>
      </div>
    </div>
  );
}
