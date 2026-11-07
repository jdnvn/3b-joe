import { useEffect, useState } from "react";
import { api, branchOf, type Listing, type Session } from "./api";
import { NewSession } from "./NewSession";
import { SessionView, STATE_STYLE } from "./SessionView";

const LIST_MS = 5000;

function useSelection() {
  const read = () => new URLSearchParams(location.search).get("s");
  const [selected, setSelected] = useState(read);
  useEffect(() => {
    const onPop = () => setSelected(read());
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  const select = (id: string | null) => {
    const url = new URL(location.href);
    if (id) url.searchParams.set("s", id);
    else url.searchParams.delete("s");
    history.pushState(null, "", url);
    setSelected(id);
  };
  return [selected, select] as const;
}

function Sidebar({
  listing,
  selected,
  onSelect,
}: {
  listing: Listing;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const repos = [...new Set(listing.sessions.map((s) => s.repo))];
  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-neutral-800">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-neutral-100">ade</span>
        <button onClick={() => onSelect(null)} className="text-neutral-500 hover:text-neutral-100" title="New agent (c)">
          + new
        </button>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto pb-4">
        {repos.map((repo) => (
          <div key={repo} className="mt-2">
            <div className="px-4 py-1 text-neutral-600">{repo}</div>
            {listing.sessions
              .filter((s) => s.repo === repo)
              .map((s) => (
                <button
                  key={s.id}
                  onClick={() => onSelect(s.id)}
                  className={`flex w-full items-baseline gap-2.5 px-4 py-1.5 text-left ${
                    s.id === selected ? "bg-neutral-900" : "hover:bg-neutral-900/60"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 shrink-0 -translate-y-0.5 rounded-full ${STATE_STYLE[s.status.state]}`} />
                  <span className="min-w-0">
                    <span className="block truncate text-neutral-200">{s.title}</span>
                    <span className="block truncate text-neutral-600">{branchOf(s)}</span>
                  </span>
                </button>
              ))}
          </div>
        ))}
      </nav>
      <div className="flex items-center justify-between border-t border-neutral-800 px-4 py-2 text-neutral-600">
        <span>{listing.box ?? "no devbox"}</span>
        {listing.box && (
          <button
            onClick={() => {
              if (confirm(`Terminate ${listing.box}? Sessions on it lose their worktrees and transcripts.`)) api.release();
            }}
            className="hover:text-red-400"
          >
            release
          </button>
        )}
      </div>
    </aside>
  );
}

export default function App() {
  const [listing, setListing] = useState<Listing>();
  const [error, setError] = useState<string>();
  const [selected, select] = useSelection();

  const refresh = () =>
    api.list().then(
      (l) => {
        setListing(l);
        setError(undefined);
      },
      (e) => setError(e.message),
    );

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, LIST_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey) return;
      const ids = listing?.sessions.map((s) => s.id) ?? [];
      const at = selected ? ids.indexOf(selected) : -1;
      if (e.key === "c") {
        e.preventDefault();
        select(null);
      } else if (e.key === "j" && ids.length) select(ids[Math.min(ids.length - 1, at + 1)]);
      else if (e.key === "k" && ids.length) select(ids[Math.max(0, at - 1)]);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const session = listing?.sessions.find((s) => s.id === selected);

  useEffect(() => {
    document.title = session ? `${session.title} · ade` : "ade";
  }, [session?.title]);

  return (
    <div className="flex h-screen bg-neutral-950 font-mono text-[13px] leading-6 text-neutral-300">
      {listing ? (
        <>
          <Sidebar listing={listing} selected={selected} onSelect={select} />
          {session ? (
            <SessionView key={session.id} session={session} onChanged={refresh} onArchived={() => select(null)} />
          ) : (
            <NewSession
              listing={listing}
              onCreated={(s) => {
                refresh().then(() => select(s.id));
              }}
            />
          )}
        </>
      ) : (
        <div className="m-auto text-neutral-600">{error ?? "loading…"}</div>
      )}
      {listing && error && <div className="fixed bottom-2 right-3 text-red-400">{error}</div>}
    </div>
  );
}
