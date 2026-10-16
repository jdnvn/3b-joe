Builds the EDGAR ontology in the `edgar` volume (`/storage/edgar/ontology.db`, SQLite with a rollback journal so readers can open it read-only).

Triggered by a daily 06:00 UTC schedule and by its own output: each run does a bounded slice of work, prints `{"phase":…}` and links back to itself until the cycle finishes, at which point it emits nothing and the chain stops. A manual run may pass `{"phase":"seed"|"enrich"|"institutions"}` to jump to a stage.

Phases:

- `seed` — first 600 tickers from `company_tickers.json` become Company objects with a size rank.
- `enrich` — for each of the top `ENRICH_TARGET` companies: submissions metadata and filing history, US postcode geocoding via zippopotam.us, annual XBRL facts (revenue, net income, assets, liabilities, equity, R&D), and up to ten recent Form 4 filings parsed into People, roles and insider transactions.
- `institutions` — a curated list of 13F filers; the latest 13F-HR information table is parsed and each position matched to a Company by normalized issuer name (exact, then unambiguous six-character prefix).

Writes are exclusive on the volume: `VOLUME ["edgar:concurrency=exclusive"]`. Only US postcodes are geocoded, since a foreign postcode would collide with a US ZIP.
