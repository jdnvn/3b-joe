Turns the city's sweeping schedule into drawable geometry: which stretch of kerb does each schedule apply to.

Runs when [Fetch city streets](<../Fetch city streets/script.py>) finishes, and passes its summary on to [Build map data](<../Build map data/script.py>).

**Inputs**

- `city_streets.json.gz` from the volume — Boston's SAM centrelines with their per-side address ranges.
- The city's `Street Sweeping Schedules` CSV, fetched live. The resource id `9fdbdcad-…` is stable but the filename changes on every republish, so the download URL is resolved through the CKAN API:
  `https://data.boston.gov/api/3/action/package_show?id=street-sweeping-schedules`.

**How a schedule finds its kerb**

The two datasets share a coordinate system nobody advertises: `losta` and `hista` in the schedule CSV are **distances in feet along the street**, not address numbers. On a healthy street they match the measured length of the SAM centreline to a fraction of a percent — Dwight St 774 vs 775, Hanson St 694 vs 694, Shawmut Ave 9,154 vs 9,132. That turns matching into arithmetic:

1. **Chain.** Thread the street's segments into ordered runs through junctions where exactly two of its own segments meet. A junction with three or more ends the chain rather than guessing a continuation.
2. **Orient.** Point each chain from its low-address end upwards, which is the direction the city stations from.
3. **Station.** Walk the chain accumulating feet, giving every vertex a distance along the street.
4. **Cut.** Clip the chain between `losta` and `hista`, splitting mid-edge, so a block ends where the city says it ends. Because SAM segments stop at intersections, a block physically cannot continue around a corner.
5. **Side.** The parity of a segment's `L_F_ADD`/`L_T_ADD` says which house numbers lie left of the chain's direction of travel. A schedule marked `Odd` goes to whichever kerb has odd numbers; the cut line is offset 5 m that way, so the two sides draw as separate lines.

Chains with no address numbers of their own borrow the street's majority parity rather than dropping off the map.

**Confidence, and what it means**

- `high` — the block's stationing was cut out of a street whose total length agrees with the schedule's, within 25%.
- `medium` — either the schedule gave no usable stationing (the block becomes the whole street), or the street's total length couldn't be confirmed, usually because only part of the street is swept. The block is still cut at its own stated feet.
- `low` — no address parity anywhere on the street, so the odd and even sides can't be told apart. Drawn on the centreline.

**Outputs**

- `blocks.json.gz` — the schedule table plus one entry per drawn line, with its coordinates, confidence, and the reason behind it.
- `match_report.json` — totals and a list of streets worth looking at, surfaced in [Review map](<../Review map/App.tsx>).

Refuses to publish if fewer than 3,000 blocks are placed.

**Where things go wrong**

Street names are joined on a normalised key — the same normalisation as the fetch step, kept in step by hand. `ALIASES` in [script.py](script.py) covers the handful the sweeping sheet spells differently (`Saint`/`Mount` variants, and typos like `Thonrdike`). Names that still don't match land in the report as `no matching street in the city layer`; the geometry code itself lives in [chains.py](chains.py).
