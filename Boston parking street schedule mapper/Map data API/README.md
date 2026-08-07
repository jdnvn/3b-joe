Serves the map's dataset.

**Route:** `GET /sweep-data` — public, because the map itself is public.

Streams `segments.json.gz` straight from the `sweep_data` volume with `Content-Encoding: gzip`, so
the bytes are never decompressed and recompressed. Roughly 400 KB for all of Boston.

- `ETag` derived from the dataset's build timestamp, with `304 Not Modified` support, so repeat
  visits re-download nothing.
- `Cache-Control: public, max-age=3600`.
- `?meta` returns just the counts and build metadata — useful for a quick health check.
- CORS is open (`Access-Control-Allow-Origin: *`) so the data can be reused elsewhere.

Replaces the old per-tile PostGIS `ST_AsMVT` query. There is no database and no tile server: the
whole city ships once and the browser computes sweep times locally, which is what makes the colours
update live as time passes.

See [script.ts](script.ts).
