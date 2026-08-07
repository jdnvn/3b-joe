A regression check against the original opensweepmap app. Nothing on the map depends on it — run it by hand after changing the matching logic.

Not linked to any step. Reads the published `segments.json.gz` from the volume and pulls the old app's 2024 Postgres dump and sidewalk geometry from GitHub (`jdnvn/opensweepmap`) through the connected GitHub connector.

**What it does.** For every sidewalk segment the old app had confidently labelled, it finds the nearest rebuilt line **on the same street and the same side** and compares day-of-week and start time. Matching like with like matters: the old geometry traced sidewalks, the rebuild traces kerbs offset from the centreline, so the geometrically nearest line is often the opposite side. Comparing against that instead reported ~72% agreement where the side-aware comparison reports ~87%.

**Reading the result.** The old labels aren't ground truth — the rebuild exists because a good number of them were wrong. What this step is for is spotting a *systematic* break: agreement collapsing, or one street contributing hundreds of differences, means the matching logic regressed rather than improved. Individual differences are expected, since the old dump is from September 2024 and the schedule CSV is current.

`no_matching_street_and_side_nearby` counts old segments with no comparable rebuilt line within 20 m. It's large and not alarming on its own: the rebuild draws one line per block where the old app drew many short sidewalk pieces.

Stdout is the summary plus up to 400 sampled differences, each with a midpoint so it can be looked at on the map.
