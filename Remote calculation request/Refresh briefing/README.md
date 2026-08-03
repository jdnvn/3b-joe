Kick-off endpoint for an on-demand rebuild: `POST /briefing-refresh` (space members only).

Responds `202 Accepted` immediately and links to [Build briefing](<../Build briefing/README.md>), which then regenerates the briefing. The page's refresh button calls this, then polls `/briefing-data` until `generatedAt` changes.

See [script.ts](script.ts).
