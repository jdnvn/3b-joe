The inbox web app, served at `GET /inbox` (space-authenticated) — open this in a browser.

A two-pane editorial "Poste Restante" mail reader: a message list on the left and a reading pane on the right. Opening a message marks it read; an unread counter and a manual read/unread toggle are provided. The list polls [the Inbox API](<../Inbox API/script.ts>) every 15s.

Client-side React (Tailwind). It fetches data from `/inbox-api` and posts to `/inbox-mark-read`, propagating the `branch` query param so draft branches hit the right data. Renders immediately and hydrates from the API — it does not read stdin.
