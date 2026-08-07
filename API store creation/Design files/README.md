Renders the six minimal shirt graphics as print-ready PNGs for Printful. **Run this by hand** before the catalogue, and again whenever a phrase changes.

No route and no upstream step — it is triggered manually, and links to [Seed catalogue](<../Seed catalogue/script.ts>) so a run produces artwork and then points the catalogue at it.

Each file is a 3600 × 4800 transparent PNG — the DTG print area of a Bella + Canvas 3001 — but the graphic itself is deliberately one small upper-chest line, no more than 2700 × 320 px. It uses JetBrains Mono ExtraBold, pinned to release `v2.304` in the [Dockerfile](Dockerfile), so the typography never shifts under an approved design. Output goes to `/storage/printfiles/<design>.png` on the `printfiles` volume, plus `manifest.json` with dimensions, digests, and the discourse source for each phrase.

The `DESIGNS` list in [designs.py](designs.py) contains the complete graphic: one phrase and one ink color. The current phrases are grounded in recognizable public developer discourse — Karpathy's original vibe-coding definition, Uncle Bob's agent workflow post, recurring Hacker News titles and established code-review language — rather than invented slogan copy. The source note is provenance, not printed text.

Garment colors and real Printful variant ids live in [Seed catalogue](<../Seed catalogue/script.ts>), because the print file must remain transparent and reusable. Re-running this step removes retired PNGs, regenerates the manifest, and then re-seeds the catalogue with new cache-busting artwork digests.
