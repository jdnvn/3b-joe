import { useEffect, useState } from "react";
import { getJSON, url } from "./api";

type Live = {
  gatekeeper?: { pending: number; active_grants: number; standing_access_eliminated: number };
  assay?: { approved: number; in_flight: number; portfolio_spend: number };
  beacon?: { overall: string; uptime_90d: number | null; active_incidents: number };
};

const APPS = [
  {
    id: "gatekeeper",
    name: "Gatekeeper",
    tagline: "Just-in-time privileged access",
    replaces: "Opal · ConductorOne · homegrown access spreadsheets",
    price: "$30k–80k / yr",
    accent: "text-amber-signal",
    border: "border-amber-signal/30",
    glow: "radial-gradient(120% 130% at 10% 0%, rgba(242,161,60,0.12), transparent 60%)",
    href: "/gatekeeper",
    bullets: [
      "Request portal with policy maximums per system",
      "Every request risk-scored and summarised for the approver",
      "Grants expire automatically and revocations are emitted",
      "Access-review CSV auditors will actually accept",
    ],
    steps: ["Gatekeeper", "Gatekeeper read", "Gatekeeper write", "Gatekeeper risk score", "Gatekeeper apply score", "Gatekeeper expiry sweep"],
  },
  {
    id: "assay",
    name: "Assay",
    tagline: "Third-party security review",
    replaces: "Vanta Vendor Risk · Whistic · Drata",
    price: "$10k–50k / yr",
    accent: "text-cyan-signal",
    border: "border-cyan-signal/30",
    glow: "radial-gradient(120% 130% at 10% 0%, rgba(79,214,192,0.12), transparent 60%)",
    href: "/assay",
    bullets: [
      "Intake form for the business, not a 300-row spreadsheet",
      "Documentation read and scored: inherent vs residual risk",
      "Findings with severity plus questions drafted for the vendor",
      "Reassessment diary so nothing renews unreviewed",
    ],
    steps: ["Assay", "Assay read", "Assay write", "Assay review", "Assay apply review", "Assay renewals"],
  },
  {
    id: "beacon",
    name: "Beacon",
    tagline: "Status page & incident comms",
    replaces: "Statuspage · incident.io · Better Uptime",
    price: "$12k–38k / yr",
    accent: "text-lime-signal",
    border: "border-lime-signal/30",
    glow: "radial-gradient(120% 130% at 10% 0%, rgba(168,224,90,0.12), transparent 60%)",
    href: "/beacon",
    bullets: [
      "Uptime checks every five minutes with 90 days of history",
      "Incidents open themselves after three failed checks",
      "Rough notes turned into customer-safe update copy",
      "Public page, component health, and postmortem timelines",
    ],
    steps: ["Beacon status", "Beacon console", "Beacon read", "Beacon write", "Beacon draft update", "Beacon monitor check", "Beacon monitor record"],
  },
];

const SPEND = [
  ["Access governance", "Opal / ConductorOne", 55000],
  ["Third-party risk", "Vanta Vendor Risk / Whistic", 25000],
  ["Status page & incident comms", "Statuspage / incident.io", 27000],
] as const;

export default function App() {
  const [live, setLive] = useState<Live>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [gk, as, bc] = await Promise.all([
        getJSON<any>("/gatekeeper/data").catch(() => null),
        getJSON<any>("/assay/data").catch(() => null),
        getJSON<any>("/beacon/data").catch(() => null),
      ]);
      if (cancelled) return;
      setLive({
        gatekeeper: gk?.stats ?? undefined,
        assay: as?.stats ?? undefined,
        beacon: bc?.stats ?? undefined,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const total = SPEND.reduce((sum, [, , cost]) => sum + cost, 0);

  return (
    <div className="grain min-h-screen">
      <title>TAWNAC — three SaaS products, built as workflows</title>
      <header
        className="border-b border-white/10"
        style={{ backgroundImage: "radial-gradient(100% 120% at 80% 0%, rgba(242,161,60,0.10), transparent 55%), radial-gradient(90% 120% at 10% 10%, rgba(79,214,192,0.08), transparent 55%)" }}
      >
        <div className="mx-auto max-w-6xl px-6 py-20 lg:px-10">
          <div className="font-mono text-[11px] uppercase tracking-[0.34em] text-bone/45">That's a workflow, not a company</div>
          <h1 className="mt-6 max-w-4xl font-display text-6xl leading-[0.95] tracking-tight sm:text-7xl">
            Three products your security team pays for.
            <span className="block italic text-bone/50">Each one is four steps and a database.</span>
          </h1>
          <p className="mt-7 max-w-2xl text-[15px] leading-relaxed text-bone/60">
            Every SaaS tool below is a form, a queue, an approval, a timer, and an audit log — the exact shape of a workflow. These three are running right now on this tenant, with real data,
            real approvals, and real AI review. Open them, break them, then look at what the vendor invoice was buying.
          </p>
          <div className="mt-10 flex flex-wrap items-baseline gap-x-10 gap-y-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-bone/40">Annual licence cost replaced</div>
              <div className="font-display text-5xl text-amber-signal">${(total / 1000).toFixed(0)}k</div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-bone/40">Workflow steps involved</div>
              <div className="font-display text-5xl">19</div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-bone/40">Vendor security reviews required</div>
              <div className="font-display text-5xl">0</div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16 lg:px-10">
        <div className="grid gap-6 lg:grid-cols-3">
          {APPS.map((app, index) => {
            const stats =
              app.id === "gatekeeper"
                ? live.gatekeeper && [
                    [`${live.gatekeeper.pending}`, "awaiting approval"],
                    [`${live.gatekeeper.active_grants}`, "live grants"],
                    [`${live.gatekeeper.standing_access_eliminated}`, "auto-revoked"],
                  ]
                : app.id === "assay"
                  ? live.assay && [
                      [`${live.assay.in_flight}`, "in review"],
                      [`${live.assay.approved}`, "approved"],
                      [`$${Math.round((live.assay.portfolio_spend ?? 0) / 1000)}k`, "portfolio"],
                    ]
                  : live.beacon && [
                      [live.beacon.overall, "status"],
                      [live.beacon.uptime_90d === null ? "—" : `${live.beacon.uptime_90d}%`, "90d uptime"],
                      [`${live.beacon.active_incidents}`, "open incidents"],
                    ];

            return (
              <a
                key={app.id}
                href={url(app.href)}
                className={`rise group flex flex-col rounded-sm border ${app.border} bg-ink-2/50 p-6 transition hover:bg-ink-2`}
                style={{ backgroundImage: app.glow, animationDelay: `${index * 90}ms` }}
              >
                <div className={`font-mono text-[10px] uppercase tracking-[0.2em] ${app.accent}`}>{app.tagline}</div>
                <h2 className="mt-3 font-display text-4xl leading-none">{app.name}</h2>
                <div className="mt-4 font-mono text-[11px] text-bone/40">Replaces {app.replaces}</div>
                <div className={`mt-1 font-mono text-[11px] ${app.accent}`}>{app.price}</div>

                <ul className="mt-5 flex-1 space-y-2">
                  {app.bullets.map((b) => (
                    <li key={b} className="flex gap-2 text-sm text-bone/70">
                      <span className={app.accent}>▸</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>

                {stats ? (
                  <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/10 pt-4">
                    {stats.map(([value, caption]) => (
                      <div key={caption}>
                        <div className={`font-display text-2xl leading-none ${app.accent}`}>{value}</div>
                        <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-bone/35">{caption}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-6 border-t border-white/10 pt-4 font-mono text-[10px] text-bone/30">loading live data…</div>
                )}

                <div className={`mt-5 font-mono text-[11px] uppercase tracking-[0.16em] ${app.accent} group-hover:underline`}>Open {app.name} →</div>
              </a>
            );
          })}
        </div>

        <section className="mt-20 grid gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h2 className="font-display text-4xl">The invoice, itemised</h2>
            <p className="mt-3 max-w-xl text-sm text-bone/55">
              Mid-market figures from public pricing and comparison data: access governance is custom-quoted but lands in the tens of thousands, compliance and vendor-risk platforms start around
              $10k and climb past $100k, and incident tooling runs roughly $25–38k for fifty engineers once on-call and AI add-ons land.
            </p>
            <table className="mt-7 w-full text-left text-sm">
              <thead className="font-mono text-[10px] uppercase tracking-[0.14em] text-bone/40">
                <tr className="border-b border-white/10">
                  <th className="py-2.5">Category</th>
                  <th className="py-2.5">Typical vendor</th>
                  <th className="py-2.5 text-right">Annual</th>
                </tr>
              </thead>
              <tbody>
                {SPEND.map(([category, vendor, cost]) => (
                  <tr key={category} className="border-b border-white/5">
                    <td className="py-3">{category}</td>
                    <td className="py-3 text-bone/55">{vendor}</td>
                    <td className="py-3 text-right font-mono">${cost.toLocaleString()}</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-3 font-display text-xl" colSpan={2}>Replaced by this workflow</td>
                  <td className="py-3 text-right font-display text-xl text-amber-signal">${total.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-4 text-xs text-bone/40">
              Illustrative mid-market list pricing, not a quote. The point is the shape of the spend, not the decimal place.
            </p>
          </div>

          <div>
            <h2 className="font-display text-4xl">How each one is built</h2>
            <p className="mt-3 text-sm text-bone/55">
              No framework, no deployment pipeline, no vendor review. A React step renders the UI, a read step serves data from SQLite on a shared volume, a write step owns every mutation and the
              audit trail, an AI step does the judgement work outside the write lock, and a scheduled step handles expiry and reminders.
            </p>
            <div className="mt-6 space-y-5">
              {APPS.map((app) => (
                <div key={app.id}>
                  <div className={`font-mono text-[10px] uppercase tracking-[0.18em] ${app.accent}`}>{app.name}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {app.steps.map((step) => (
                      <span key={step} className="rounded-sm border border-white/12 bg-ink-2/60 px-2 py-1 font-mono text-[10px] text-bone/60">{step}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 rounded-sm border border-white/10 bg-ink-2/50 p-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-bone/40">What you get that the SaaS doesn't give you</div>
              <ul className="mt-3 space-y-2 text-sm text-bone/70">
                <li>▸ The data is yours, in a file you can query.</li>
                <li>▸ The approval rules are code you can read in one screen.</li>
                <li>▸ Every route is authenticated by the platform, so there is no login system to own.</li>
                <li>▸ Changing behaviour is an edit, not a feature request to a vendor roadmap.</li>
              </ul>
            </div>
          </div>
        </section>

        <footer className="mt-20 border-t border-white/10 pt-6 font-mono text-[11px] text-bone/35">
          Demo data is synthetic. Gatekeeper, Assay, and Beacon each keep their own SQLite database on a named volume in this space.
        </footer>
      </main>
    </div>
  );
}
