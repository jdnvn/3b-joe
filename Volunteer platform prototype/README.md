An intelligence platform built on public SEC EDGAR data, modelled on the Palantir Foundry/Gotham workflow: an ontology of real-world objects and links, an object explorer, link analysis, geospatial and temporal views, cross-filtered analytics, analyst writeback (tags, notes, watchlists, investigations) and an audit trail.

Everything is derived from free, unauthenticated public sources — no credentials or connectors are needed.

**Flow**

1. [Ingest ontology](<./Ingest ontology/>) — scheduled daily at 06:00 UTC, self-links to page through work. Builds the SQLite ontology in the `edgar` volume from EDGAR submissions, XBRL company facts, Form 3/4/5 ownership XML, Form 13F-HR information tables and postcode geocoding.
2. [Query API](<./Query API/>) — read-only HTTP route `/foundry/api` serving every read the console makes (object search, object views, graph expansion, path finding, map, timeline, analytics, cases, audit, live EDGAR full-text search).
3. [Action API](<./Action API/>) — HTTP route `/foundry/action` handling analyst writeback and appending to the audit log.
4. [Foundry](./Foundry/) — the console itself at `/foundry`.

All three routes use `route_auth = "space"`, so only members of this space can reach them.

**Ontology**

| Object | Source |
| --- | --- |
| Company | `company_tickers.json` + `data.sec.gov/submissions` |
| Person (insider) | Form 3/4/5 reporting owner blocks |
| Filing | submissions filing history |
| Insider transaction | Form 4 transaction tables |
| Institution | Form 13F-HR filers and their information tables |
| Investigation | analyst writeback |

Links: officer/director relationships, filings, insider transactions, 13F positions, derived SIC peers, derived co-board relationships, and case membership.

**Operational notes**

- The ingest step keeps its cursor in the `state` table and re-runs itself until a cycle completes; a manual run can pass `{"phase":"seed"|"enrich"|"institutions"}` to jump to a stage.
- A draft branch has its own copy of the `edgar` volume, so a freshly published version starts with an empty ontology until the schedule runs — run [Ingest ontology](<./Ingest ontology/>) manually to populate it immediately.
- Requests to SEC are throttled to roughly seven per second with a descriptive user agent, per SEC's access policy. Change the contact address in [Ingest ontology/script.ts](<./Ingest ontology/script.ts>) before heavy use.
- The universe is the first 600 tickers by size; the first 150 get full enrichment (`COMPANY_UNIVERSE`, `ENRICH_TARGET`, `COMPANIES_PER_RUN` at the top of the ingest script).
- 13F holdings are matched to companies by normalized issuer name, so coverage is partial by design; unmatched positions are counted in the filer's portfolio total but not linked.
