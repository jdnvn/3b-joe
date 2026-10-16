Serves the aggregated outage dataset as JSON at `GET /red-squares-data` (space members only).

Reads `/storage/github_outages/outages.json`, produced by [the Refresh outages step](<../Refresh outages/script.ts>). Returns `503` if the cache has never been built. [The Red squares page](<../Red squares/App.tsx>) fetches this endpoint on load.
