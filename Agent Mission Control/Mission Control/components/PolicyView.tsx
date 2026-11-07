import { dateTime, usd } from "../lib/format";
import type { Capability, Catalog, Probe, TaskSpec } from "../lib/types";
import { CAP_TONE, CapBadge, SectionTitle } from "./ui";

const NET_LABEL: Record<string, [string, string, string]> = {
  open: ["Open", "cooperative", "Commands can reach the internet. Not restricted per agent; web_fetch's allowlist does not bind code."],
  disabled: ["No code execution", "enforced", "run_command was removed from every agent in this task."],
  deny: ["Execution without network", "unavailable", "Cannot be enforced on 3B, so every run_command call is refused (fail closed)."],
};

export function PolicyView({ spec, capabilities }: { spec: TaskSpec; capabilities: Capability[] }) {
  const p = spec.policy;
  const net = NET_LABEL[p.execNetwork] ?? [p.execNetwork, "limited", ""];
  const rows: [string, string][] = [
    ["Task budget", usd(p.budgetUsd)],
    ["Per-agent budget", usd(p.agentBudgetUsd)],
    ["Concurrent agents", String(p.maxConcurrentAgents)],
    ["Agent instances", String(p.maxInstances)],
    ["Delegation depth", String(p.maxDepth)],
    ["Review rounds", String(p.maxReviewRounds)],
    ["Turns per agent", String(p.maxTurnsPerAgent)],
    ["Deadline", dateTime(p.deadlineAt)],
    ["Independent review gate", p.requireReview ? "required" : "off"],
    ["Verified tests gate", p.requireTests ? "required" : "off"],
  ];
  return (
    <div className="space-y-6 p-5">
      <p className="max-w-3xl text-[13px] text-dim">
        This is the policy snapshot written when the task was created. Agents cannot write it, and nothing in this page can loosen it after launch; the runtime checks it on every tool call and every tick.
      </p>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="panel p-4">
          <SectionTitle>Limits</SectionTitle>
          <dl className="space-y-1">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-line/50 py-1 text-[12.5px]">
                <dt className="text-dim">{k}</dt>
                <dd className="tabular font-mono text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="panel p-4">
          <SectionTitle>Network</SectionTitle>
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[14px] font-semibold uppercase tracking-wider">{net[0]}</span>
            <CapBadge status={net[1]} />
          </div>
          <p className="mt-1 text-xs text-dim">{net[2]}</p>
          <div className="mt-4">
            <div className="label-caps mb-1">web_fetch allowlist</div>
            {p.webDomains.length ? (
              <div className="flex flex-wrap gap-1">
                {p.webDomains.map((d) => (
                  <span key={d} className="rounded-[2px] bg-void px-1.5 font-mono text-[11px] text-dim">
                    {d}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-faint">None, so web_fetch is not available.</p>
            )}
          </div>
        </div>
        <div className="panel p-4">
          <SectionTitle>Task tool ceiling</SectionTitle>
          <ul className="columns-2 gap-3 text-[12px]">
            {Object.keys(spec.catalog.tools).map((t) => {
              const on = p.allowedTools.includes(t);
              return (
                <li key={t} className={`break-inside-avoid py-0.5 ${on ? "text-ink" : "text-faint line-through"}`}>
                  <span className={`mr-1 font-mono ${on ? "text-go" : "text-faint"}`}>{on ? "●" : "○"}</span>
                  {spec.catalog.tools[t]!.label}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <ProfileMatrix catalog={spec.catalog} allowed={p.allowedTools} />
      <CapabilityTable capabilities={capabilities} />
    </div>
  );
}

export function ProfileMatrix({ catalog, allowed }: { catalog: Catalog; allowed?: string[] }) {
  const tools = Object.keys(catalog.tools);
  const profiles = Object.entries(catalog.profiles);
  const rolesFor = (p: string) =>
    Object.entries(catalog.roles)
      .filter(([, r]) => r.profile === p)
      .map(([, r]) => r.label);
  return (
    <div>
      <SectionTitle>Permission profiles</SectionTitle>
      <p className="-mt-1 mb-2 text-xs text-faint">
        Roles with the same profile share one implementation and differ only in persona. A child gets its role's profile ∩ its parent's tools ∩ the task ceiling{allowed ? " (struck columns are outside this task's ceiling)" : ""}.
      </p>
      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[900px] text-[12px]">
          <thead>
            <tr className="border-b border-line">
              <th className="sticky left-0 bg-panel px-3 py-2 text-left font-normal">
                <span className="label-caps">Profile · roles</span>
              </th>
              {tools.map((t) => (
                <th key={t} className="h-28 w-7 px-0 align-bottom font-normal">
                  <div className={`mx-auto w-4 rotate-180 whitespace-nowrap pb-1 font-mono text-[10.5px] [writing-mode:vertical-rl] ${allowed && !allowed.includes(t) ? "text-faint line-through" : "text-dim"}`}>
                    {t}
                  </div>
                </th>
              ))}
              <th className="px-3 text-left font-normal">
                <span className="label-caps">Can spawn</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {profiles.map(([id, prof]) => (
              <tr key={id} className="border-b border-line/50">
                <td className="sticky left-0 bg-panel px-3 py-1.5" title={prof.description}>
                  <div className="font-display text-[12.5px] font-semibold uppercase tracking-wider">{prof.label}</div>
                  <div className="font-mono text-[10.5px] text-faint">{rolesFor(id).join(", ") || "—"}</div>
                </td>
                {tools.map((t) => {
                  const has = prof.tools.includes(t);
                  const off = allowed && !allowed.includes(t);
                  return (
                    <td key={t} className="text-center">
                      {has ? <span className={off ? "text-faint" : "text-go"}>{off ? "○" : "●"}</span> : <span className="text-line-strong">·</span>}
                    </td>
                  );
                })}
                <td className="px-3 font-mono text-[10.5px] text-dim">{prof.canSpawn.join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CapabilityTable({ capabilities }: { capabilities: Capability[] }) {
  const order = ["enforced", "limited", "cooperative", "observed", "unavailable"];
  const sorted = [...capabilities].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return (
    <div>
      <SectionTitle
        right={
          <span className="flex flex-wrap gap-2">
            {order.map((s) => (
              <span key={s} title={CAP_TONE[s]?.hint}>
                <CapBadge status={s} />
              </span>
            ))}
          </span>
        }
      >
        What is actually enforced
      </SectionTitle>
      <div className="panel divide-y divide-line/60">
        {sorted.map((c) => (
          <div key={c.id} className="grid gap-2 px-4 py-2.5 md:grid-cols-[260px_110px_1fr]">
            <div className="text-[13px] font-medium">{c.control}</div>
            <div>
              <CapBadge status={c.status} />
            </div>
            <div className="text-[12.5px] leading-relaxed text-dim">{c.mechanism}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CapabilitiesPage({ capabilities, catalog, probe }: { capabilities: Capability[]; catalog: Catalog; probe: Probe | null }) {
  const limits = Object.entries(catalog.hardLimits);
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-6">
      <div>
        <div className="label-caps !text-signal">Platform capabilities</div>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-wide">Controls, and how far they go</h1>
        <p className="mt-1 max-w-3xl text-sm text-dim">
          Every control in Mission Control is listed here with the mechanism behind it. Controls that 3B cannot enforce are marked unavailable and requests that depend on them are
          refused rather than pretended.
        </p>
      </div>
      <CapabilityTable capabilities={capabilities} />
      <div className="grid gap-5 md:grid-cols-3">
        <div className="panel p-4">
          <SectionTitle>Last isolation probe</SectionTitle>
          {probe ? (
            <dl className="space-y-1 text-[12.5px]">
              {(
                [
                  ["Process-group kill", probe.processKill],
                  ["Network namespace", probe.netNamespace],
                  ["Privilege drop", probe.privilegeDrop],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between border-b border-line/50 py-1">
                  <dt className="text-dim">{k}</dt>
                  <dd className={`font-mono ${v ? "text-go" : "text-stop"}`}>{v ? "available" : "unavailable"}</dd>
                </div>
              ))}
              <div className="pt-1 font-mono text-[10.5px] text-faint">
                execution {probe.execId} · {dateTime(probe.at)}
              </div>
            </dl>
          ) : (
            <p className="text-xs text-faint">Runs with the first Isolated Tool Runner batch of any of your tasks.</p>
          )}
        </div>
        <div className="panel p-4">
          <SectionTitle>Hard limits</SectionTitle>
          <dl className="space-y-1 text-[12.5px]">
            {limits.map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-line/50 py-1">
                <dt className="text-dim">{k}</dt>
                <dd className="tabular font-mono">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="panel p-4">
          <SectionTitle>Model and pricing</SectionTitle>
          <div className="font-mono text-[13px] text-signal">{catalog.model.id}</div>
          <dl className="mt-2 space-y-1 text-[12.5px]">
            {Object.entries(catalog.model.pricingUsdPerMTok).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-line/50 py-1">
                <dt className="text-dim">{k}</dt>
                <dd className="tabular font-mono">${v} / M tokens</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-faint">{catalog.model.pricingSource}. Costs shown in Mission Control are estimates computed from reported token usage.</p>
        </div>
      </div>
      <ProfileMatrix catalog={catalog} />
      <div>
        <SectionTitle>Roles</SectionTitle>
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {Object.entries(catalog.roles).map(([id, r]) => (
            <div key={id} className="panel p-3">
              <div className="flex items-center gap-2">
                <span className="font-display text-[13px] font-semibold uppercase tracking-wider">{r.label}</span>
                <span className="font-mono text-[10.5px] text-faint">
                  {r.profile} · effort {r.effort}
                </span>
              </div>
              <p className="mt-1 text-xs text-dim">{r.summary}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
