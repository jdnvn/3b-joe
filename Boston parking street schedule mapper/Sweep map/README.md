The public map — colour-coded Boston sidewalks showing how long until the street sweeper comes.

**Route:** `GET /sweep` — public webpage.

Fetches [`/sweep-data`](<../Map data API/script.ts>) once, then does everything client-side with
MapLibre GL over CARTO dark basemap tiles. Sidewalks are drawn as coloured lines: red means the
sweeper is due imminently, green means it's days away.

Because the schedule rules ship to the browser rather than the computed answer, the colours are
correct for the current moment and refresh every minute without another request. [`sweep.ts`](sweep.ts)
holds that logic — day-of-week and week-of-month bitmasks, overnight windows that cross midnight,
and the April–November season for schedules not flagged year-round.

Tapping a sidewalk shows the street, side, block, the full schedule in words, and the countdown to
the next sweep. "Locate me" centres on the browser's position.

Deliberately not in this version: time-travel slider, "best parking near me" ranking, and street
search. The data pipeline underneath matters more first.

See [App.tsx](App.tsx).
