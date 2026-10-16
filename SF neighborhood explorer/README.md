An interactive, opinionated San Francisco guide for a first-time visitor who wants to walk the city — learn its history, see the iconic sights, and know which neighborhoods to avoid.

A single react step, [SF Guide](<SF Guide/App.tsx>), serves the whole app at `/sf-explorer` (space-authenticated). It renders a dark, editorial map of the city with colour-coded neighborhood markers (unmissable / worth a wander / go but stay sharp / skip on foot), a detail panel with history and concrete recommendations, a three-day walking itinerary, and practical local advice.

There are no connectors, no schedules, and no side effects — the content is static and lives in [SF Guide/data.ts](<SF Guide/data.ts>). Basemap tiles are fetched by the visitor's browser from CARTO's public CDN.
