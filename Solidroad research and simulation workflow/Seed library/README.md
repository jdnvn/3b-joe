Seeds and re-seeds the scenario library that the whole simulator runs on.

The scenarios live in [scenarios.ts](scenarios.ts) as code — six support situations from the Tines domain (runaway story loops, credential scoping, an SSO lockout, records/case field drift, vendor rate limits, a data-residency review). Each carries a customer persona, a difficulty, a channel, a `hiddenContext` the simulated customer only reveals when asked, the ideal resolution, and the scoring rubric.

Run this step manually after editing `scenarios.ts`. It upserts by scenario id into the `scenarios` table of the SQLite database at `/storage/solidroad/db.sqlite` (schema in [db.ts](db.ts)), so past runs and scores are preserved.

The `solidroad` volume is mounted with `concurrency=exclusive` here because this step and [the scoring step](<../Score run (AI)/script.ts>) are its only writers.
