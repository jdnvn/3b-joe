import { useCallback, useEffect, useState } from "react";

// Every view choice lives in the query string so any view can be shared by
// copying the address: ?task=…&tab=…&agent=…&artifact=…&show=…&page=…
export type UrlState = {
  page: "task" | "new" | "capabilities";
  task: string;
  tab: "org" | "timeline" | "agent" | "artifacts" | "approvals" | "policy";
  agent: string;
  artifact: string;
  show: string; // comma-separated timeline categories; empty = all
  filter: "all" | "active" | "done";
};

const TABS = ["org", "timeline", "agent", "artifacts", "approvals", "policy"];

function read(): UrlState {
  const q = new URLSearchParams(window.location.search);
  const page = q.get("page");
  const tab = q.get("tab") ?? "org";
  const filter = q.get("filter");
  return {
    page: page === "new" || page === "capabilities" ? page : "task",
    task: q.get("task") ?? "",
    tab: (TABS.includes(tab) ? tab : "org") as UrlState["tab"],
    agent: q.get("agent") ?? "",
    artifact: q.get("artifact") ?? "",
    show: q.get("show") ?? "",
    filter: filter === "active" || filter === "done" ? filter : "all",
  };
}

const DEFAULTS: Partial<Record<keyof UrlState, string>> = { page: "task", tab: "org", filter: "all" };

function write(s: UrlState, push: boolean) {
  const q = new URLSearchParams();
  (Object.keys(s) as (keyof UrlState)[]).forEach((k) => {
    const v = s[k];
    if (v && v !== DEFAULTS[k]) q.set(k, v);
  });
  const qs = q.toString();
  const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
  if (url === `${window.location.pathname}${window.location.search}`) return;
  if (push) window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

export function useUrlState() {
  const [state, setState] = useState<UrlState>(read);
  useEffect(() => {
    const onPop = () => setState(read());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const update = useCallback((patch: Partial<UrlState>, opts: { push?: boolean } = {}) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      write(next, opts.push ?? true);
      return next;
    });
  }, []);
  return [state, update] as const;
}
