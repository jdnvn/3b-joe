A fast, colour-coded map of Boston street cleaning: green means park here, red means move your car. It replaces the original opensweepmap's Flask + PostGIS + vector-tile stack with a static data pipeline and a single client-side map.

**Who it's for.** Anyone parking in Boston who wants to know, at a glance, when their kerb gets swept — and which kerb they're actually looking at.

**Entry points**

- [`/sweep`](<Sweep map/App.tsx>) — the public map.
- [`/sweep-data`](<Map data API/script.ts>) — the compact block file the map fetches once on load.
- [`/sweep-review`](<Review map/App.tsx>) — space-only. The blocks the matcher couldn't fully confirm, so they can be eyeballed on a map instead of trusted blindly.
- [`/sweep-review-data`](<Review data API/script.ts>) — space-only, feeds the review map.

**The flow**

```mermaid
graph LR
  A[Fetch city streets] --> B[Match schedules to blocks] --> C[Build map data]
  C -.-> D[Map data API] --> E[Sweep map]
  C -.-> F[Review data API] --> G[Review map]
```

[Fetch city streets](<Fetch city streets/script.py>) runs weekly and publishes Boston's SAM street centrelines. [Match schedules to blocks](<Match schedules to blocks/script.py>) pulls the city's sweeping schedule live and places each schedule on the correct stretch of the correct kerb. [Build map data](<Build map data/script.py>) encodes the result into ~180 KB gzipped. The dashed edges aren't links — the route steps read the same `sweep_data` volume on demand.

**Data sources.** Both are open city data, no credentials:

- [Boston Segments (SAM)](https://gisportal.boston.gov/arcgis/rest/services/Infrastructure/OpenData/MapServer/8) — block-scoped centrelines carrying the address range on each side.
- [Street Sweeping Schedules](https://data.boston.gov/dataset/street-sweeping-schedules) — updated daily, resolved through the CKAN API.

**Why these two.** The join between them is arithmetic rather than guesswork, and that's the whole design. The schedule's `losta`/`hista` are distances in feet along the street, which match the measured centreline to a fraction of a percent, so blocks can be cut exactly. Address-range parity says which kerb is the odd side, so nothing has to trust a hand-entered `side` field. And because SAM segments stop at intersections, a schedule's colour cannot run around a corner onto a street swept on a different day. The earlier build, which matched the legacy app's sidewalk geojson by cross-street name, got both of those wrong: an audit of Shawmut Ave against house-number parity found 27 of 160 segments on the physically wrong side, and Friday's colour visibly bled up perpendicular streets.

**No server-side clock.** The payload holds schedules, not colours. The browser computes the next sweep for every block from the day and week-of-month flags in the visitor's own time zone, and recolours on a one-minute tick. See `nextSweep()` in [Sweep map/sweep.ts](<Sweep map/sweep.ts>).

**Side effects.** None. Every step is read-only apart from writing the `sweep_data` volume.

**Operational notes**

- Nothing is published unless it looks whole: the fetch step refuses fewer than 15,000 segments, and the matching and build steps refuse fewer than 3,000 blocks.
- `match_report.json` on the volume lists streets whose stationing or parity didn't check out; the review map shows the same list.
- [Compare with old labels](<Compare with old labels/script.py>) is a manual regression check against the original app's 2024 labels. Run it after changing matching logic — currently ~87% agreement on comparable street-and-side pairs.

**Common changes**

- Colour thresholds and the legend: `COLOR_EXPRESSION` and `LEGEND` in [Sweep map/sweep.ts](<Sweep map/sweep.ts>).
- How far apart the two kerbs are drawn: `KERB_OFFSET_METRES` in [Match schedules to blocks/script.py](<Match schedules to blocks/script.py>).
- A street name the sweeping sheet spells differently: `ALIASES` in the same file.
- Season handling: `SEASON_START_MONTH`/`SEASON_END_MONTH` in [Sweep map/sweep.ts](<Sweep map/sweep.ts>).
