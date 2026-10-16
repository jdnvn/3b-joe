A single-page guide to San Francisco for a first-time visitor on foot: an interactive map of 19 neighborhoods scored from "unmissable" to "skip on foot", each with history, specific things to do, and safety caveats.

Served at `/sf-explorer` (space members only). No external APIs or connectors — all content is curated in [data.ts](data.ts) and rendered by [App.tsx](App.tsx). Map tiles load in the browser from CARTO's public basemap CDN (OpenStreetMap data); markers are projected with Web Mercator at zoom 14 over a fixed bounding box of the city.

To change a rating, blurb, or add a neighborhood, edit `HOODS` in [data.ts](data.ts). The three-day route lives in `ITINERARY` and the practical tips in `RULES` in the same file.
