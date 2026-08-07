Serves a design's print-ready PNG so Printful's servers can download the artwork when an order is submitted.

**Trigger:** `GET /store-print-file?design=<slug>` — a **public** route. It has to be public: Printful fetches print files from an anonymous server-side request, with no credential to present. Only artwork is exposed here, never customer or order data, and the slug is validated against `[a-z0-9-]` so nothing outside `/storage/printfiles` can be read.

The PNGs are produced by [Design files](<../Design files/script.py>) on the `printfiles` volume, mounted read-only here, and streamed to the response rather than buffered — each is a 3600×4800 transparent PNG of a few hundred KB.

Unknown or malformed slugs return `404`/`400`. [Submit to Printful](<../Submit to Printful/script.ts>) builds the URLs it sends to Printful, appending the artwork digest as a cache-buster.
