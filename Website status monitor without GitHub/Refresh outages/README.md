Rebuilds the outage dataset behind the Red Squares heatmap, hourly (`17 * * * *`).

Data comes straight from GitHub's Statuspage — no GitHub repo, no third-party dataset:

- `https://www.githubstatus.com/history.json?page=1..5` lists incident codes for roughly the last 15 months.
- `https://www.githubstatus.com/incidents/<code>.json` gives each incident's `started_at` / `resolved_at`.

Incidents are sliced across midnight so each day is credited only the downtime it actually saw, then aggregated into per-day hours, incident counts and worst impact for the last 364 days. The result is written to `/storage/github_outages/outages.json`, which [the Outage data step](<../Outage data/script.ts>) serves.

Maintenance and unrated incidents are excluded. Unresolved incidents count up to "now".
