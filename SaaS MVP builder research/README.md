Three SaaS products a security or IT team normally buys, rebuilt as working apps inside one workflow. The internal shorthand is TAWNAC — *that's a workflow, not a company*. The sales point is concrete: open each app, use it, then look at what the licence was buying.

Start at **[`/suite`](<Suite home/App.tsx>)**, which lists the three apps with live data pulled from their own APIs and an itemised view of the spend they replace.

**The three apps**

| App | Replaces | Typical annual licence |
|---|---|---|
| **Gatekeeper** — just-in-time privileged access, at [`/gatekeeper`](<Gatekeeper/App.tsx>) | Opal, ConductorOne | $30k–80k |
| **Assay** — third-party security review, at [`/assay`](<Assay/App.tsx>) | Vanta Vendor Risk, Whistic, Drata | $10k–50k |
| **Beacon** — status page and incident comms, at [`/beacon`](<Beacon console/App.tsx>) with the public page at [`/status`](<Beacon status/App.tsx>) | Statuspage, incident.io, Better Uptime | $12k–38k |

Figures are illustrative mid-market list pricing, not quotes.

**How each app is shaped**

Every one of them is the same five pieces, which is the whole argument:

1. A **React step** renders the UI and fetches its own data from the browser, so the page paints immediately.
2. A **read step** serves the entire view in one JSON response from SQLite on a read-only mount.
3. A **write step** owns every mutation, validates it, stamps the authenticated caller on it, and appends to an audit table in the same transaction. It is the only exclusive writer, and it makes no network calls, so it holds the lock for milliseconds.
4. An **AI step** does the judgement work — risk scoring, vendor assessment, drafting customer copy — with no volume mount at all, so a slow model never blocks anyone. A small applier step writes the result back under the lock, and refuses to if a human decided in the meantime.
5. A **scheduled step** does the work that makes the product real rather than a form: expiring access, chasing reviews, running uptime checks.

**Triggers**

- Web pages: `/suite`, `/gatekeeper`, `/assay`, `/beacon`, `/status`.
- APIs: `/gatekeeper/data`, `/gatekeeper/submit`, `/assay/data`, `/assay/submit`, `/beacon/data`, `/beacon/update`, `/beacon/draft` — each documented in the step's `api.json`.
- Schedules: [Gatekeeper expiry sweep](<Gatekeeper expiry sweep/script.ts>) every 15 minutes, [Beacon monitor check](<Beacon monitor check/script.ts>) every 5 minutes, [Assay renewals](<Assay renewals/script.ts>) daily at 08:00. Schedules run on the published version only.
- Manual: [Seed demo data](<Seed demo data/script.ts>) creates the schemas and loads the synthetic demo records. **Run this first on any new branch** — draft branches get their own copy of each volume, so a fresh draft starts with empty databases and the read APIs will report `initialised: false` until it runs.

**Identity and access**

Every route is space-authenticated by default. There is no login system in this workflow: the read APIs report the platform's authenticated caller and the write APIs stamp that email on every record and audit entry, which is also how Gatekeeper enforces that nobody approves their own access request. The one route you may genuinely want to open up is the Beacon status page — see [Beacon status/README.md](<Beacon status/README.md>).

**Storage**

Three named volumes, one per app: `gatekeeper`, `assay`, `beacon`, each holding a single SQLite database. Readers mount read-only, writers mount `concurrency=exclusive` because they all update the same database path. Splitting the apps across three volumes means a busy access queue never serialises behind a vendor assessment.

**Side effects**

Read-write within this workflow's own volumes, and outbound calls to Anthropic for the three AI steps. Nothing else is touched: the scheduled steps emit revocation tasks and reminders as JSON rather than delivering them, so you can link your own notification step (Slack, email, Okta, your ITSM) without this workflow having opinions about it. [Beacon monitor check](<Beacon monitor check/script.ts>) makes outbound GET requests to whatever URLs are configured on components — currently `https://example.com/`, so point them at real endpoints before reading anything into the uptime numbers.

**Common changes**

- Add a system to Gatekeeper, or change a policy maximum: the `systems` table, seeded in [Seed demo data/script.ts](<Seed demo data/script.ts>).
- Change how risk is judged: the prompt in [Gatekeeper risk score/script.ts](<Gatekeeper risk score/script.ts>).
- Change what a vendor review looks for: the prompt in [Assay review/script.ts](<Assay review/script.ts>).
- Add a monitored component or change the failure threshold: the `components` table and `FAILURES_TO_OPEN` in [Beacon monitor record/script.ts](<Beacon monitor record/script.ts>).
- Deliver notifications instead of just emitting them: link a step downstream of [Gatekeeper expiry sweep](<Gatekeeper expiry sweep/script.ts>) or [Assay renewals](<Assay renewals/script.ts>).
- Adjust the pricing table on the landing page: `SPEND` in [Suite home/App.tsx](<Suite home/App.tsx>).

**Operational notes**

The demo data is synthetic and safe to destroy — rerun [Seed demo data](<Seed demo data/script.ts>) to reset all three apps to a clean, populated state. If a read API returns `initialised: false`, the seed has not run on this branch. If an AI step fails, the request or vendor stays in its pre-assessment state and is visible in the UI as still being scored; rerunning the step is safe.
