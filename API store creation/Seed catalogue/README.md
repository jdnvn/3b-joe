Creates the store's SQLite schema and loads the product catalogue. **Run this once by hand** before the shop is usable, and again whenever you change the product list.

No route and no upstream step — it is triggered manually.

Writes `/storage/store/store.db` on the `store` volume as an exclusive writer, so it can never interleave with an order being recorded. The database uses `journal_mode = DELETE` rather than WAL, because WAL needs a writable shared-memory file and the read-only steps mount the volume `:ro`.

**Schema:** `products`, `variants` (one row per size, holding the authoritative `stock` count), `orders`, `order_items`.

The catalogue itself is the `CATALOGUE` array in [script.ts](script.ts). Products and variants are upserted by id, so re-running is safe and **does not reset stock levels** — existing rows keep their counts, and only new variants get their seed stock. Adjust stock for existing variants from the [Admin](../Admin/App.tsx) page instead.

Prices here are what the storefront displays; the amount actually charged is read from this same table by [Create checkout session](<../Create checkout session/script.ts>), so the two cannot drift.
