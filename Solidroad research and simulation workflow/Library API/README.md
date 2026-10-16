Read-only JSON API behind the console. Route: `GET /solidroad/api/library` (space members only).

- `GET /solidroad/api/library` — the scenario library plus a summary of every recorded run (id, scenario, participant, overall score, per-criterion scores). Used by the library, dashboard, and benchmark views.
- `GET /solidroad/api/library?run=<id>` — one run in full, including the transcript and the complete scorecard with evidence quotes.

The `hidden_context` and `ideal_resolution` columns are deliberately never served — they are the answer key, and only [the customer simulator](<../Customer sim (AI Agent)/agent.ts>) and [the scorer](<../Score run (AI)/script.ts>) read them.

Mounts the `solidroad` volume read-only and reads the SQLite database seeded by [Seed library](<../Seed library/script.ts>). Returns empty collections when the database does not exist yet.
