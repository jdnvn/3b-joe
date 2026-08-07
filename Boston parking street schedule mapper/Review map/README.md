Private QA page for block assignments the pipeline isn't sure about. Kept off the public map
deliberately — uncertainty belongs here, not in front of someone looking for a parking space.

**Route:** `GET /sweep-review` — space members only.

Two categories, plotted on a map and listed in a filterable panel:

- **Disagrees with the old label** (orange) — block matching and the old PostGIS data reached
  different answers. Selecting one shows both schedules side by side, with the one currently live on
  the map highlighted, so it can be checked against the street.
- **Ambiguous** (purple) — several blocks overlap the segment, which usually means the city's own
  schedule rows overlap.

Also lists the cross-street names that still fail to resolve against OpenStreetMap; each one is a
single decision that fixes every segment on that street.

Reads from [Review data API](<../Review data API/script.ts>).

See [App.tsx](App.tsx).
