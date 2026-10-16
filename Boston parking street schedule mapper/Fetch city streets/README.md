Fetches Boston's official street centrelines and publishes them as the geometric base the rest of the pipeline builds on.

Runs weekly (`0 6 * * 1`), and can be run by hand whenever the city's data changes.

**Source.** The official [Boston Street Segments (SAM System)](https://data.boston.gov/dataset/boston-street-segments-sam-system) dataset, fetched from Analyze Boston's CKAN datastore in pages of 2,000 records sorted by `_id`:

```
https://data.boston.gov/api/3/action/datastore_search?resource_id=6fa7932b-7bc8-42bc-9250-168d5f5dc1ad
```

No credentials are required. This city-maintained copy includes SAM segment IDs, address ranges, and longitude/latitude `shape_wkt` geometry. It replaces the ArcGIS query endpoint, which was timing out even for tiny requests. WKT paths are converted to the existing coordinate format; as before, the first path of multipart segments is retained.

Transient network failures and HTTP 408/429/5xx responses (500, 502, 503, 504) receive up to two retries with 1- and 2-second backoff. Requests have a 25-second socket timeout within a 270-second download budget. Every page must match the exact reported count, and a changing total aborts the run. Invalid geometry also aborts; failed runs leave the previous published file untouched.

**Why this layer.** Two of its properties are what make correct block-and-side matching possible:

- Segments are **block-scoped**. They start and end at intersections and never continue around a corner, so a schedule's colour cannot bleed onto a perpendicular street.
- Every segment carries the address range on each side — `L_F_ADD`/`L_T_ADD` and `R_F_ADD`/`R_T_ADD`. The parity of those numbers tells us which kerb is the odd side, so nothing downstream has to trust a hand-entered `side` attribute.

Intersections are shared vertices: the endpoints of segments meeting at a junction are identical coordinates, which lets [the matching step](<../Match schedules to blocks/script.py>) build the street graph by exact coordinate lookup rather than a distance tolerance.

**Output.** Writes `city_streets.json.gz` to the `sweep_data` volume — one record per segment with its id, display name, a normalised `key` for joining against schedule street names, the left and right address ranges, and the coordinate path. Stdout is a short summary, which flows on to `Match schedules to blocks`.

The step refuses to publish if fewer than 15,000 segments come back, so a truncated or degraded response can't quietly shrink the map.

**Name normalisation.** `normalise()` in [script.py](script.py) lowercases, strips punctuation, and folds street-type and direction words to a canonical short form (`avenue`/`av` → `ave`, `saint` → `st`, `mount` → `mt`). The same function is applied to the sweeping schedule's street names in the matching step — if you change the table here, change it there too.
