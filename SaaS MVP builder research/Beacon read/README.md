Read-only API for Beacon at `GET /beacon/data`, contract in [api.json](api.json). Backs both the public page and the console.

Buckets the last 90 days of checks into one entry per component per day with uptime percentage and average latency, computes each component's 90-day uptime and average latency, attaches every incident's updates newest-first with resolved component names, and derives the overall status (the worst component status, nudged to at least `degraded` while an incident is open) along with active incident count, incidents in the last 90 days, mean time to resolve, and fleet-wide uptime.

Read-only mount on the `beacon` volume; returns `initialised: false` before the database exists.
