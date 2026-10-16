Read-only HTTP route `/foundry/api` (space members only) backing every read in the [Foundry](../Foundry/) console. Mounts the `edgar` volume read-only.

Dispatch is on the `op` query parameter: `overview`, `ontology`, `search` (with `type=company|person|filing|transaction|institution`), `object`, `graph`, `path`, `map`, `timeline`, `dashboard`, `cases`, `case`, `audit`, `explorations`, `watchlist`, and `fulltext` (proxied live to EDGAR full-text search and joined back to the ontology).

Company-scoped ops share one filter model — `q`, repeated `sic`/`state`/`exchange`/`category`, `minRevenue`, `tag`, `watchlist=1`, `caseId` — which is what makes cross-filtering consistent across the explorer, map, and analytics views. Responses are JSON with `Cache-Control: no-store`.
