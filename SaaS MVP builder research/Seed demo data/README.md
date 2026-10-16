Creates the three SQLite databases and fills them with realistic demo data. Run it once by hand before opening the apps; run it again to reset everything to a clean demo state.

It writes:

- `/storage/gatekeeper/db.sqlite` — 8 systems across cloud, identity, data, finance, security and GTM, and 8 access requests spanning pending, approved, denied and expired, each with a plausible risk assessment and audit history.
- `/storage/assay/db.sqlite` — 6 vendors across the pipeline, from one still being assessed to an approved HR platform and a rejected screen recorder, with findings, questions and review dates.
- `/storage/beacon/db.sqlite` — 5 components with 90 days of checks at four checks a day (including three seeded outages), one active incident and two resolved ones with full update timelines.

`SEED_MODE=append` skips the truncation and leaves existing rows in place; the default resets. Schemas are in [schema.ts](schema.ts), which is the single source of truth copied into each writer step.

Databases use `journal_mode = DELETE` rather than WAL: WAL needs a writable shared-memory file, which a read-only mount cannot provide, and the read steps mount these volumes read-only.

Mounts all three volumes as an exclusive writer. Nothing else in the workflow depends on its output.
