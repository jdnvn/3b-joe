The whole product in one page — the browser console for the simulator. Route: `GET /solidroad` (space members only), title "CX Simulator".

Client-side routes (react-router on `window.__ROUTE_PATH__`):

- `/` — scenario library and the quality dashboard: every recorded run, per-criterion averages, and human vs AI overall.
- `/sim/:scenarioId` — a live simulation: streams NDJSON from [the customer sim agent](<../Customer sim (AI Agent)/README.md>), then "End & score" POSTs the transcript to [the grader](<../Score run (AI)/README.md>) and jumps to the scorecard.
- `/run/:runId` — one run's scorecard: per-criterion scores, evidence quotes, coaching, and the full transcript.
- `/benchmark` — runs [the AI rep](<../Benchmark AI rep (AI)/README.md>) through a scenario, scores the resulting transcript with the same grader (`participant.type = "ai"`), and shows humans and the AI side by side per criterion.

All data comes from fetches to the sibling `/solidroad/api/*` routes; the page itself renders instantly with no upstream step. The rep's display name is asked for once and kept in `localStorage`. Draft-branch fetches propagate the `?branch=` query param from the page URL.
