Serves the stored briefing as JSON at `GET /briefing-data` (space members only).

Reads `/storage/briefing/latest.json` from the `briefing` volume read-only and returns it verbatim. If no briefing has been built yet it returns `{ "empty": true, ... }` with a 200 so the page can render a friendly prompt instead of an error.

See [script.ts](script.ts) and [api.json](api.json).
