The analyst console, served as a single-page app at `/foundry` for space members. Reads from [Query API](<../Query API/>) and writes through [Action API](<../Action API/>); it holds no data of its own.

Views (selected with `?v=`, all filter state kept in the URL so any view is shareable):

- **Command** — ontology counts, latest filings, insider activity, pipeline state and lineage.
- **Object explorer** — typed search with facet filters, sortable object sets, bulk actions (watch, tag, add to case, send to link analysis) and saved explorations.
- **Link analysis** — force-directed link chart with expandable seeds, link-type toggles, depth control and shortest-path finding.
- **Map** — contiguous-US basemap (TopoJSON decoded client-side from `us-atlas`) with headquarters sized by revenue or filing volume; clicking a state cross-filters every view.
- **Timeline** — filing volume by month and form, with an event feed.
- **Analytics** — cross-filtered aggregates: industry, state, insider flow, R&D intensity, institutional ownership, filing mix.
- **Investigations** — cases with linked objects, notes and their activity trail.
- **Document search** — live EDGAR full-text search joined back to the ontology.
- **Ontology** — object types, properties, link types and data lineage.
- **Audit** — every writeback, newest first.

Files: [App.tsx](./App.tsx) (shell and most views), [objectview.tsx](./objectview.tsx), [graph.tsx](./graph.tsx), [map.tsx](./map.tsx), [charts.tsx](./charts.tsx) (SVG charts, no chart library), [ui.tsx](./ui.tsx) (primitives), [api.ts](./api.ts) (fetch helpers and formatting).
