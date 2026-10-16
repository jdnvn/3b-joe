A parody of GitHub's contribution graph: a year-long heatmap where each red square is a day GitHub was broken, shaded by how many hours it stayed broken. Modelled on red-squares.cian.lol, but with the outage data taken straight from GitHub's own status page rather than a third-party GitHub repository.

**Triggers**

- [Red squares](<Red squares/App.tsx>) — the page, at `/red-squares` (space members only).
- [Outage data](<Outage data/script.ts>) — JSON API at `/red-squares-data`, fetched by the page.
- [Refresh outages](<Refresh outages/script.ts>) — hourly cron (`17 * * * *`) that rebuilds the dataset.

**The flow**

The cron step pages `https://www.githubstatus.com/history.json` for incident codes across the last ~15 months, fetches each incident's JSON for its start and resolution times, slices incidents across midnight, and aggregates per-UTC-day downtime hours, incident counts and worst impact for the last 364 days. The result is cached in the `github_outages` volume as `outages.json`; the data route serves that file, and the page renders it.

Read-only against GitHub — no writes anywhere, no connectors, no credentials needed.

**Operational notes**

If the page shows "Couldn't load outage data", the cache hasn't been built on this branch yet: run [Refresh outages](<Refresh outages/script.ts>) manually. Shading thresholds live in `level()` in [Red squares/App.tsx](<Red squares/App.tsx>); the lookback window and impact filtering live in [Refresh outages/script.ts](<Refresh outages/script.ts>).
