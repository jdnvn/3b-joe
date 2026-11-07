import { useMemo, useState } from "react";
import type { Catalog, ExecNetwork } from "../lib/types";
import { CapBadge, SectionTitle } from "./ui";

const ALWAYS = ["team_status", "submit_final"];

const NETWORK: { id: ExecNetwork; title: string; status: string; body: string }[] = [
  {
    id: "open",
    title: "Open",
    status: "cooperative",
    body: "run_command executions can reach the internet through the platform proxy. Nothing restricts that traffic per agent; the web domain allowlist below only governs the web_fetch tool, and code can bypass it.",
  },
  {
    id: "disabled",
    title: "No code execution",
    status: "enforced",
    body: "run_command is removed from every agent's tool set. File editing, artifacts and web_fetch (if allowlisted) still work.",
  },
  {
    id: "deny",
    title: "Execution without network",
    status: "unavailable",
    body: "3B steps cannot create network namespaces or per-execution egress rules, so this cannot be enforced. Tasks that choose it keep run_command listed but every call is refused (fails closed).",
  },
];

type Num = { key: string; label: string; step: number; min: number; limitKey: string; unit?: string; help: string };
const NUMBERS: Num[] = [
  { key: "budgetUsd", label: "Task budget", step: 0.5, min: 0.5, limitKey: "budgetUsd", unit: "$", help: "Shared by every agent. Each model request reserves its worst-case cost first." },
  { key: "agentBudgetUsd", label: "Per-agent budget", step: 0.25, min: 0.25, limitKey: "agentBudgetUsd", unit: "$", help: "Ceiling for one instance; children get at most their parent's remainder." },
  { key: "maxConcurrentAgents", label: "Concurrent agents", step: 1, min: 1, limitKey: "maxConcurrentAgents", help: "Agents taking model turns at the same time." },
  { key: "maxInstances", label: "Agent instances", step: 1, min: 1, limitKey: "maxInstances", help: "Total instances the task may ever create, including the coordinator." },
  { key: "maxDepth", label: "Delegation depth", step: 1, min: 0, limitKey: "maxDepth", help: "0 = coordinator works alone; 2 = coordinator → lead → worker." },
  { key: "maxReviewRounds", label: "Review rounds", step: 1, min: 0, limitKey: "maxReviewRounds", help: "Times a finished agent can be sent back for revision." },
  { key: "deadlineMinutes", label: "Deadline", step: 1, min: 2, limitKey: "deadlineMinutes", unit: "min", help: "Wall-clock limit from creation. The task times out at its next tick after this." },
  { key: "maxTurnsPerAgent", label: "Turns per agent", step: 1, min: 2, limitKey: "maxTurnsPerAgent", help: "Model requests one agent may make." },
];

export function NewTask({ catalog, onCreate, busy }: { catalog: Catalog; onCreate: (body: Record<string, unknown>) => Promise<void>; busy: boolean }) {
  const d = catalog.defaults ?? {};
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [kind, setKind] = useState<"coding" | "general">("coding");
  const [nums, setNums] = useState<Record<string, string>>(() => Object.fromEntries(NUMBERS.map((n) => [n.key, String(d[n.key] ?? "")])));
  const [network, setNetwork] = useState<ExecNetwork>((d.execNetwork as ExecNetwork) ?? "open");
  const [domains, setDomains] = useState("");
  const [tools, setTools] = useState<string[]>(() => Object.keys(catalog.tools));
  const [requireReview, setRequireReview] = useState(true);
  const [requireTests, setRequireTests] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const domainList = useMemo(() => [...new Set(domains.split(/[\s,]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))], [domains]);

  const problems: string[] = [];
  for (const n of NUMBERS) {
    const v = Number(nums[n.key]);
    const max = catalog.hardLimits[n.limitKey];
    if (nums[n.key] === "" || !Number.isFinite(v)) problems.push(`${n.label} is required`);
    else if (v < n.min || (max !== undefined && v > max)) problems.push(`${n.label} must be between ${n.min} and ${max}`);
  }
  if (Number(nums.agentBudgetUsd) > Number(nums.budgetUsd)) problems.push("Per-agent budget cannot exceed the task budget");
  if (title.trim().length < 3) problems.push("Title needs at least 3 characters");
  if (goal.trim().length < 10) problems.push("Goal needs at least 10 characters");

  const groups: [string, string][] = [
    ["runtime", "Coordination (runtime, no code execution)"],
    ["wait", "Waiting"],
    ["approval", "Owner approvals"],
    ["tool-runner", "Workspace & execution (Isolated Tool Runner)"],
  ];

  const toolNote = (id: string): string | null => {
    if (ALWAYS.includes(id)) return "always on";
    if (id === "run_command" && network === "disabled") return "removed: code execution disabled";
    if (id === "run_command" && network === "deny") return "every call refused: network deny is unavailable";
    if (id === "web_fetch" && domainList.length === 0) return "removed: add allowlisted domains";
    return null;
  };

  async function submit() {
    setError(null);
    if (problems.length) {
      setError(problems[0]!);
      return;
    }
    const policy: Record<string, unknown> = Object.fromEntries(NUMBERS.map((n) => [n.key, Number(nums[n.key])]));
    policy.execNetwork = network;
    policy.webDomains = domainList;
    policy.allowedTools = tools;
    policy.requireReview = requireReview;
    policy.requireTests = requireTests;
    try {
      await onCreate({ type: "create", title: title.trim(), goal: goal.trim(), kind, policy });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-6">
      <div className="mb-5">
        <div className="label-caps !text-signal">New task</div>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-wide">Brief the coordinator</h1>
        <p className="mt-1 max-w-2xl text-sm text-dim">
          A coordinator reads the goal, decides which specialists it needs and spawns them within the limits below. Every limit is checked in code on each tool call; agents can
          narrow permissions for their children but never widen them.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        <section className="panel corner p-4">
          <SectionTitle>Mission</SectionTitle>
          <label className="mb-3 block">
            <span className="mb-1 block text-xs text-dim">Title</span>
            <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Add retry with backoff to the HTTP client" />
          </label>
          <label className="mb-3 block">
            <span className="mb-1 block text-xs text-dim">Goal and acceptance criteria</span>
            <textarea
              className="field min-h-48 font-mono text-[12.5px] leading-relaxed"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              maxLength={20000}
              placeholder="Describe the outcome, constraints, and how you'll judge it. For code, include file names, language and how tests should run."
            />
          </label>
          <div className="flex gap-2">
            {(["coding", "general"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`flex-1 rounded-[3px] border px-3 py-2 text-left ${kind === k ? "border-signal bg-signal/10" : "border-line-strong hover:border-dim"}`}
              >
                <div className="font-display text-[13px] font-semibold uppercase tracking-wider">{k}</div>
                <div className="text-xs text-dim">{k === "coding" ? "Workspaces, patches, review and tests before delivery" : "Research, writing and analysis delivered as documents"}</div>
              </button>
            ))}
          </div>

          <div className="mt-5">
            <SectionTitle>Delivery gates</SectionTitle>
            <Toggle checked={requireReview} onChange={setRequireReview} label="Require an independent approving review" sub="Every delivered patch must be approved by a different agent." />
            <Toggle
              checked={requireTests}
              onChange={setRequireTests}
              label="Require verified test evidence"
              sub="The review must cite a passing run_command from the reviewer's own workspace."
            />
            <p className="mt-1 text-xs text-faint">If a gate fails, the coordinator can still deliver but the task is marked “Delivered · gaps”.</p>
          </div>
        </section>

        <section className="panel p-4">
          <SectionTitle>Limits</SectionTitle>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            {NUMBERS.map((n) => (
              <label key={n.key} className="block" title={n.help}>
                <span className="mb-1 flex items-baseline justify-between text-xs text-dim">
                  {n.label}
                  <span className="tabular font-mono text-[10.5px] text-faint">
                    max {n.unit === "$" ? "$" : ""}
                    {catalog.hardLimits[n.limitKey]}
                    {n.unit === "min" ? "m" : ""}
                  </span>
                </span>
                <div className="relative">
                  {n.unit === "$" && <span className="absolute left-2 top-1/2 -translate-y-1/2 font-mono text-xs text-faint">$</span>}
                  <input
                    className={`field tabular font-mono ${n.unit === "$" ? "pl-5" : ""}`}
                    type="number"
                    inputMode="decimal"
                    min={n.min}
                    max={catalog.hardLimits[n.limitKey]}
                    step={n.step}
                    value={nums[n.key]}
                    onChange={(e) => setNums((s) => ({ ...s, [n.key]: e.target.value }))}
                  />
                </div>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-faint">Hard limits come from policy.json and cannot be raised from this page or by agents.</p>
        </section>

        <section className="panel p-4 lg:col-span-2">
          <SectionTitle>Code execution network</SectionTitle>
          <div className="grid gap-2 md:grid-cols-3">
            {NETWORK.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setNetwork(n.id)}
                className={`rounded-[3px] border p-3 text-left transition-colors ${network === n.id ? "border-signal bg-signal/[0.07]" : "border-line-strong hover:border-dim"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[13px] font-semibold uppercase tracking-wider">{n.title}</span>
                  <CapBadge status={n.status} />
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-dim">{n.body}</p>
              </button>
            ))}
          </div>
          <label className="mt-4 block">
            <span className="mb-1 flex items-center justify-between text-xs text-dim">
              web_fetch allowlist
              <span className="font-mono text-[10.5px] text-faint">
                {domainList.length}/{catalog.hardLimits.webDomains} domains · subdomains included · HTTPS only
              </span>
            </span>
            <input className="field font-mono" value={domains} onChange={(e) => setDomains(e.target.value)} placeholder="docs.python.org, developer.mozilla.org" />
          </label>
        </section>

        <section className="panel p-4 lg:col-span-2">
          <SectionTitle
            right={
              <span className="flex gap-2">
                <button type="button" className="text-xs text-dim hover:text-ink" onClick={() => setTools(Object.keys(catalog.tools))}>
                  Select all
                </button>
                <button type="button" className="text-xs text-dim hover:text-ink" onClick={() => setTools(ALWAYS)}>
                  Minimum
                </button>
              </span>
            }
          >
            Task tool ceiling
          </SectionTitle>
          <p className="-mt-1 mb-3 text-xs text-faint">
            The most any agent in this task can ever hold. Each role's profile narrows it further, and extra tools need your approval. No external connectors (repositories,
            deployments, chat) are configured, so push, merge and deploy are not offered.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map(([exec, label]) => {
              const ids = Object.keys(catalog.tools).filter((id) => catalog.tools[id]!.executor === exec);
              if (!ids.length) return null;
              return (
                <div key={exec}>
                  <div className="label-caps mb-1.5">{label}</div>
                  <ul className="space-y-1">
                    {ids.map((id) => {
                      const t = catalog.tools[id]!;
                      const note = toolNote(id);
                      const locked = ALWAYS.includes(id);
                      const checked = locked || tools.includes(id);
                      return (
                        <li key={id}>
                          <label className={`flex items-start gap-2 rounded-[3px] px-1.5 py-1 hover:bg-raised ${locked ? "opacity-70" : ""}`}>
                            <input
                              type="checkbox"
                              className="mt-0.5 accent-[#ffb21a]"
                              checked={checked}
                              disabled={locked}
                              onChange={(e) => setTools((s) => (e.target.checked ? [...new Set([...s, id])] : s.filter((x) => x !== id)))}
                            />
                            <span className="min-w-0">
                              <span className="flex flex-wrap items-center gap-x-2 text-[13px]">
                                {t.label}
                                <span className="font-mono text-[10.5px] text-faint">{t.risk}</span>
                                {note && checked && <span className={`font-mono text-[10.5px] ${note.startsWith("always") ? "text-faint" : "text-limit"}`}>{note}</span>}
                              </span>
                              <span className="block text-xs text-faint">{t.description}</span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="sticky bottom-0 mt-5 flex items-center gap-4 border-t border-line bg-void/95 py-3 backdrop-blur">
        <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
          {busy ? "Launching…" : "Launch task"}
        </button>
        <span className={`text-sm ${error ? "text-stop" : "text-faint"}`}>
          {error ?? (problems.length ? problems[0] : `Model ${catalog.model.id} · output priced $${catalog.model.pricingUsdPerMTok.output}/M tokens`)}
        </span>
      </div>
    </div>
  );
}

function Toggle({ checked, onChange, label, sub }: { checked: boolean; onChange: (v: boolean) => void; label: string; sub: string }) {
  return (
    <label className="flex items-start gap-2 py-1">
      <input type="checkbox" className="mt-1 accent-[#ffb21a]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-[13px]">{label}</span>
        <span className="block text-xs text-faint">{sub}</span>
      </span>
    </label>
  );
}
