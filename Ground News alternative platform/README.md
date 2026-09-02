A free, no-account Ground News–style aggregator called **Common Ground**. It ingests headlines from ~35 US and international outlets across the political spectrum, clusters them into stories, computes each story's left/center/right coverage breakdown, flags one-sided "blindspot" stories, and serves a web app to browse and compare coverage.

**Flow**
- [Fetch news](<Fetch news/>) — cron (every 30 min): pulls RSS/Atom feeds, clusters articles from the last 72h by weighted-token cosine similarity, and writes SQLite to the `news` volume (exclusive writer).
- [News API](<News API/>) — `GET /ground-api`: reads the volume read-only and returns clustered stories with bias counts and blindspot flags as JSON.
- [Ground](Ground/) — `/ground`: the React frontend (search, Top stories / Blindspots / All tabs, per-story left/center/right comparison modal). Headlines link to original publishers.

**Common changes**: add/re-rate outlets in [Fetch news/sources.ts](<Fetch news/sources.ts>); clustering threshold and blindspot rules live in [Fetch news/script.ts](<Fetch news/script.ts>) and [News API/script.ts](<News API/script.ts>).
