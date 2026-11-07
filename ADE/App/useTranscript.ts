import { useEffect, useState } from "react";
import { api, type Status } from "./api";

interface Cache {
  offset: number;
  events: unknown[];
  status?: Status;
}

const caches = new Map<string, Cache>();
const POLL_MS = 2000;

export function useTranscript(id: string, runId: string) {
  const [cache, setCache] = useState<Cache>(() => caches.get(id) ?? { offset: 0, events: [] });
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setCache(caches.get(id) ?? { offset: 0, events: [] });
    setError(undefined);

    const tick = async () => {
      const current = caches.get(id) ?? { offset: 0, events: [] };
      try {
        const poll = await api.poll(id, current.offset);
        if (cancelled) return;
        const next = { offset: poll.next, events: [...current.events, ...poll.lines], status: poll.status };
        caches.set(id, next);
        setCache(next);
        setError(undefined);
        if (poll.next < poll.size) timer = setTimeout(tick, 0);
        else if (poll.status.state === "running") timer = setTimeout(tick, POLL_MS);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
        timer = setTimeout(tick, POLL_MS * 3);
      }
    };
    tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, runId]);

  return { events: cache.events, status: cache.status, error };
}
