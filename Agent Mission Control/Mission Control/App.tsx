import { useCallback, useEffect, useState } from "react";
import { CapabilitiesPage } from "./components/PolicyView";
import { NewTask } from "./components/NewTask";
import { TaskRail, TopBar } from "./components/Shell";
import { TaskView } from "./components/TaskView";
import { Empty } from "./components/ui";
import { sendCommand } from "./lib/api";
import { useUrlState } from "./lib/url";
import { useMission } from "./lib/useMission";

type Toast = { id: number; tone: "ok" | "err"; text: string; notes?: string[] };

export default function App() {
  const [url, setUrl] = useUrlState();
  const { data, refresh } = useMission(url.page === "task" ? url.task : "", url.tab === "agent" ? url.agent : "");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((s) => [...s.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((s) => s.filter((x) => x.id !== id)), t.tone === "err" ? 9000 : 6000);
  }, []);

  const act = useCallback(
    async (body: Record<string, unknown>, done?: string) => {
      setBusy(true);
      try {
        const r = await sendCommand(body);
        toast({ tone: "ok", text: done ?? "Command accepted", notes: r.notes?.length ? r.notes : r.appliesAt ? [`Applies: ${r.appliesAt}`] : undefined });
        refresh({ overview: true });
        return true;
      } catch (e) {
        toast({ tone: "err", text: e instanceof Error ? e.message : String(e) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh, toast],
  );

  const create = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      try {
        const r = await sendCommand(body);
        if (!r.taskId) throw new Error(r.error ?? "The task was not created");
        toast({ tone: "ok", text: "Task launched", notes: r.notes });
        setUrl({ page: "task", task: r.taskId, tab: "org", agent: "", artifact: "", show: "" });
        refresh({ overview: true });
      } finally {
        setBusy(false);
      }
    },
    [refresh, setUrl, toast],
  );

  const overview = data.overview;
  const tasks = overview?.tasks ?? [];

  // Land on the most recent task when none is selected.
  useEffect(() => {
    if (url.page === "task" && !url.task && tasks.length) setUrl({ task: tasks[0]!.id }, { push: false });
  }, [url.page, url.task, tasks.length]);

  const task = data.task && data.task.spec.id === url.task ? data.task : null;

  useEffect(() => {
    document.title =
      url.page === "new" ? "New task · Agent Mission Control" : url.page === "capabilities" ? "Capabilities · Agent Mission Control" : task ? `${task.spec.title} · Agent Mission Control` : "Agent Mission Control";
  }, [url.page, task?.spec.title]);

  return (
    <div className="flex h-screen flex-col">
      <TopBar
        overview={overview}
        lastOk={data.lastOk}
        error={data.error}
        now={now}
        url={url}
        setUrl={(p) => setUrl(p)}
        busy={busy}
        onHalt={() => act({ type: "halt_all" }, "Global halt recorded: every task stops at its next tick")}
        onRelease={() => act({ type: "release_all" }, "Halt released: halted tasks need Resume")}
      />
      {data.error && overview && (
        <div className="border-b border-stop/30 bg-stop/5 px-4 py-1 font-mono text-[11.5px] text-stop">
          Refresh failed: {data.error}. Showing the last data received; retrying automatically.
        </div>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-[300px_minmax(0,1fr)]">
        <TaskRail
          tasks={tasks}
          selected={url.page === "task" ? url.task : ""}
          filter={url.filter}
          now={now}
          onSelect={(id) => setUrl({ page: "task", task: id, agent: "", artifact: "", show: "" })}
          onFilter={(f) => setUrl({ filter: f }, { push: false })}
        />
        <main className="flex min-h-0 flex-col overflow-y-auto">
          {!overview ? (
            <div className="p-8">{data.error ? <Empty>Couldn't reach Mission API: {data.error}</Empty> : <Empty>Loading mission state…</Empty>}</div>
          ) : url.page === "new" ? (
            <NewTask catalog={overview.catalog} onCreate={create} busy={busy} />
          ) : url.page === "capabilities" ? (
            <CapabilitiesPage capabilities={overview.capabilities} catalog={overview.catalog} probe={overview.probe} />
          ) : !url.task ? (
            <Welcome onNew={() => setUrl({ page: "new" })} />
          ) : data.taskError ? (
            <div className="p-8">
              <Empty>{data.taskError}</Empty>
            </div>
          ) : !task ? (
            <div className="p-8">
              <Empty>Loading task…</Empty>
            </div>
          ) : (
            <TaskView task={task} now={now} url={url} setUrl={setUrl} act={act} busy={busy} capabilities={overview.capabilities} catalog={overview.catalog} transcript={data.transcript} />
          )}
        </main>
      </div>
      <div className="pointer-events-none fixed bottom-4 right-4 z-30 flex w-[min(26rem,90vw)] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`rise pointer-events-auto rounded-[3px] border bg-hull px-3 py-2 shadow-xl ${t.tone === "err" ? "border-stop/60" : "border-signal/50"}`}>
            <div className={`text-[13px] ${t.tone === "err" ? "text-stop" : "text-ink"}`}>{t.text}</div>
            {t.notes?.map((n, i) => (
              <div key={i} className="mt-0.5 text-xs text-dim">
                {n}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Welcome({ onNew }: { onNew: () => void }) {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <div className="label-caps !text-signal">Standing by</div>
      <h1 className="mt-2 font-display text-3xl font-bold tracking-wide">No missions yet</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-dim">
        Describe a coding or research goal and a coordinator assembles a small team for it: coders, reviewers, testers or researchers as the task needs, each in its own isolated workspace, inside the budgets and permissions you set.
      </p>
      <button type="button" className="btn btn-primary mt-6" onClick={onNew}>
        Brief a new task
      </button>
    </div>
  );
}
