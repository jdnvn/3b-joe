import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, getState } from "./api";
import { TERMINAL, type EventRecord, type Overview, type TaskBundle, type TranscriptRecord } from "./types";

// One refresh loop for the whole page. Each cycle waits for the previous one to
// settle, fetches the overview (every few cycles), the selected task's delta
// (events since the last seen sequence number) and the selected agent's
// transcript only when its size changed. Terminal tasks refresh slowly.

const ACTIVE_MS = 3000;
const IDLE_MS = 10000;
const MAX_EVENTS = 4000;

export type TaskData = Omit<TaskBundle, "events"> & { events: EventRecord[] };

export type MissionData = {
  overview: Overview | null;
  task: TaskData | null;
  taskError: string | null;
  transcript: { agentId: string; records: TranscriptRecord[]; truncated: boolean; size: number } | null;
  error: string | null;
  lastOk: number;
  loading: boolean;
};

export function useMission(taskId: string, agentId: string) {
  const [data, setData] = useState<MissionData>({ overview: null, task: null, taskError: null, transcript: null, error: null, lastOk: 0, loading: true });
  const want = useRef({ taskId, agentId });
  want.current = { taskId, agentId };
  const wakeRef = useRef<() => void>(() => {});
  const forceOverview = useRef(true);

  const refresh = useCallback((opts: { overview?: boolean } = {}) => {
    if (opts.overview) forceOverview.current = true;
    wakeRef.current();
  }, []);

  useEffect(() => {
    let stopped = false;
    const ctrl = new AbortController();
    let cycle = 0;
    let loadedTask = "";
    let since = 0;
    let events: EventRecord[] = [];
    let transcriptKey = "";

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        const t = setTimeout(resolve, ms);
        wakeRef.current = () => {
          clearTimeout(t);
          resolve();
        };
      });

    (async () => {
      while (!stopped) {
        const { taskId: tid, agentId: aid } = want.current;
        let active = false;
        try {
          if (forceOverview.current || cycle % 3 === 0 || !tid) {
            forceOverview.current = false;
            const overview = await getState<Overview>({ view: "overview" }, ctrl.signal);
            if (stopped) return;
            setData((d) => ({ ...d, overview, error: null, lastOk: Date.now(), loading: false }));
            active = overview.tasks.some((t) => !TERMINAL.includes(t.status));
          }
          if (tid) {
            if (tid !== loadedTask) {
              loadedTask = tid;
              since = 0;
              events = [];
              transcriptKey = "";
              setData((d) => ({ ...d, task: null, taskError: null, transcript: null }));
            }
            try {
              const bundle = await getState<TaskBundle>({ view: "task", taskId: tid, since: String(since) }, ctrl.signal);
              if (stopped || want.current.taskId !== tid) continue;
              const seen = new Set(events.map((e) => e.seq));
              const fresh = bundle.events.filter((e) => !seen.has(e.seq));
              events = [...events, ...fresh].sort((a, b) => a.seq - b.seq).slice(-MAX_EVENTS);
              if (events.length) since = events[events.length - 1]!.seq;
              const task: TaskData = { ...bundle, events, eventsTruncated: bundle.eventsTruncated || (since > 0 && events.length >= MAX_EVENTS) };
              active = !task.state || !TERMINAL.includes(task.state.status);
              setData((d) => ({ ...d, task, taskError: null, lastOk: Date.now(), loading: false }));

              if (aid && task.state?.agents?.[aid]) {
                const size = task.transcriptSizes[aid] ?? 0;
                const key = `${tid}:${aid}:${size}`;
                if (key !== transcriptKey) {
                  const t = await getState<{ agentId: string; truncated: boolean; records: TranscriptRecord[] }>(
                    { view: "transcript", taskId: tid, agentId: aid },
                    ctrl.signal,
                  );
                  if (stopped) return;
                  transcriptKey = key;
                  setData((d) => ({ ...d, transcript: { agentId: aid, records: t.records, truncated: t.truncated, size } }));
                }
              } else if (transcriptKey) {
                transcriptKey = "";
                setData((d) => ({ ...d, transcript: null }));
              }
            } catch (e) {
              if (stopped) return;
              if (e instanceof ApiError && (e.status === 403 || e.status === 404 || e.status === 400)) {
                setData((d) => ({ ...d, task: null, taskError: e.message, loading: false }));
              } else throw e;
            }
          }
        } catch (e) {
          if (stopped) return;
          setData((d) => ({ ...d, error: e instanceof Error ? e.message : String(e), loading: false }));
        }
        cycle++;
        await sleep(active ? ACTIVE_MS : IDLE_MS);
      }
    })();

    return () => {
      stopped = true;
      ctrl.abort();
      wakeRef.current();
    };
  }, []);

  // Selection changes should not wait for the next timer.
  useEffect(() => {
    wakeRef.current();
  }, [taskId, agentId]);

  return { data, refresh };
}
