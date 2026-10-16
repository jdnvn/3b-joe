The page itself: a GitHub-contribution-graph parody at `/red-squares` where every red square is a day GitHub had an incident, shaded by hours of downtime.

Renders immediately and fetches `/red-squares-data` client-side ([the Outage data step](<../Outage data/script.ts>)), so the page never waits on the aggregation. Hovering a square shows that day's incidents with links to the status-page permalinks.

Shading buckets: <30 min, <2 h, <6 h, 6 h+.
