Encodes the matched blocks into the file the map downloads, and lists the ones worth a human look.

Runs when [Match schedules to blocks](<../Match schedules to blocks/script.py>) finishes. Reads and writes the `sweep_data` volume only — no network.

**Encoding.** Coordinates are quantised to 1e-5 degrees (about a metre, finer than the map ever renders) and delta-encoded along each line. The whole city lands around 180 KB gzipped, which is why the browser can fetch it once and recolour every block locally as time passes, with no tile server and no round trips.

**Outputs**

- `segments.json.gz` — `quant`, the schedule table, and one delta-encoded line per block. Served by [Map data API](<../Map data API/script.ts>) and decoded by `decode()` in [the map's sweep.ts](<../Sweep map/sweep.ts>). The schedule row layout is positional, so if you add a field here, add it there.
- `meta.json` — counts, payload size, and the confidence breakdown.
- `review.json.gz` — every block whose reason wasn't a clean stationed cut, with the schedule it was given and a midpoint to fly to. Served by [Review data API](<../Review data API/script.ts>).

Refuses to publish if fewer than 3,000 blocks survive encoding.
