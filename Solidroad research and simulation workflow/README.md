A working rebuild of [Solidroad](https://www.solidroad.com)'s core product — AI training simulations plus rubric-based QA for support teams — as a single 3B workflow, to test the thesis that it's "a workflow, not a company." The demo domain is Tines support, so the team can dogfood it: the simulated customers have Tines problems (runaway story loops, credential scoping, SSO lockouts, records drift, vendor rate limits, data residency).

**Open it at the `/solidroad` route (space members only).**

#### What Solidroad does, and what this rebuilds

1. **Training simulations** — an AI plays a lifelike customer with a persona, difficulty, and a hidden root cause it won't volunteer; a rep practices against it. Rebuilt in [Customer sim (AI Agent)](<Customer sim (AI Agent)/README.md>) + the chat UI in [Console](Console/README.md).
2. **Rubric QA** — every conversation is graded 0–100 per criterion with evidence quotes and coaching. Rebuilt in [Score run (AI)](<Score run (AI)/README.md>).
3. **The roadmap ("AI agents benchmarked against humans on the same scorecard")** — rebuilt in [Benchmark AI rep (AI)](<Benchmark AI rep (AI)/README.md>): an AI rep works the same scenarios against the same simulated customers and is graded by the same grader, giving a criterion-by-criterion human-vs-AI readiness table.

#### The flow

All steps are HTTP routes serving the console; there are no step-to-step links.

- [Console](Console/README.md) — `GET /solidroad`, the React app (library, live sim, scorecards, dashboard, benchmark).
- [Library API](<Library API/README.md>) — `GET /solidroad/api/library`, scenarios + run history (never serves the hidden answer key).
- [Customer sim (AI Agent)](<Customer sim (AI Agent)/README.md>) — `POST /solidroad/api/customer`, streaming role-play.
- [Score run (AI)](<Score run (AI)/README.md>) — `POST /solidroad/api/score`, grades a transcript and records the run.
- [Benchmark AI rep (AI)](<Benchmark AI rep (AI)/README.md>) — `POST /solidroad/api/benchmark`, AI-vs-AI conversation producing a gradable transcript.
- [Seed library](<Seed library/README.md>) — manual step; edit [scenarios.ts](<Seed library/scenarios.ts>) and run it to change the scenario library.

State lives in a SQLite database on the `solidroad` volume (`scenarios` + `runs`). All model calls go through the "Anthropic - Rosie" connector; the workflow writes nothing to any external system.

#### Common changes

- New scenario or rubric tweak: edit [Seed library/scenarios.ts](<Seed library/scenarios.ts>), run the step.
- Grading strictness/prompt: [Score run (AI)/script.ts](<Score run (AI)/script.ts>).
- The AI rep's knowledge base: [Benchmark AI rep (AI)/kb.ts](<Benchmark AI rep (AI)/kb.ts>).
- Customer behaviour: [Customer sim (AI Agent)/system.md](<Customer sim (AI Agent)/system.md>).
