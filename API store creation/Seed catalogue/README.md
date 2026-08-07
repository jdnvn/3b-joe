Creates the store's SQLite schema and loads the product catalogue. **Run [Design files](<../Design files/script.py>) first** — this step refuses to run without a print-file manifest, because a catalogue entry with no artwork cannot be printed.

Triggered manually, or automatically as the downstream step of a [Design files](<../Design files/script.py>) run.

Writes `/storage/store/store.db` on the `store` volume as an exclusive writer, so it can never interleave with an order being recorded. The database uses `journal_mode = DELETE` rather than WAL, because WAL needs a writable shared-memory file and the read-only steps mount the volume `:ro`. It also reads the `printfiles` volume read-only to pick up each design's digest.

**Schema:** `products`, `variants`, `orders`, `order_items`. New columns are added by `ALTER TABLE` when missing, so re-running on an existing database is safe. `variants.stock` survives from the pre-Printful version of this store and is no longer used — nothing is held in stock. `variants.available` is the switch the [Admin](../Admin/App.tsx) page flips to stop selling a size.

**The catalogue** is the `CATALOGUE` array plus the `SIZES` table in [script.ts](script.ts). `SIZES` maps each size to its **Printful catalogue variant id** for product 71, the Bella + Canvas 3001 in Black, and to a retail price; 2XL is priced higher because it costs more to print. Products are upserted by id and anything dropped from the array is marked inactive rather than deleted, so old orders still resolve to a product name.

Prices here are what the storefront displays, and [Create checkout session](<../Create checkout session/script.ts>) reads the same rows when charging, so the two cannot drift. The step exits non-zero if any variant ends up without a Printful variant id.
