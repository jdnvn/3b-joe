Serves the review queue for [Review map](<../Review map/App.tsx>).

**Route:** `GET /sweep-review-data` — space members only, since this is internal QA rather than
something the public should read.

Combines three files from the `sweep_data` volume into one gzipped response: `review.json.gz` (the
uncertain and disagreeing segments), the schedule table and `scheduleIds` from `segments.json.gz`
so both candidate schedules can be shown in full, and `match_report.json` for the list of
cross-street names that still don't resolve.

See [script.ts](script.ts).
