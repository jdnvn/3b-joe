The briefing dashboard, served at `GET /briefing` (space members only) — a dark, editorial "Morning Dispatch" page.

Renders immediately, then fetches `/briefing-data` client-side (forwarding the current query string so draft branches hit the draft route). Shows Claude's headline, summary and priority list, today's calendar timeline, and three GitHub sections: review requests, your open PRs, and assigned issues, with age badges that turn red past a week.

The refresh button POSTs to `/briefing-refresh` and polls until a new briefing lands.

UI in [App.tsx](App.tsx); the HTML shell and font loading in [render.ts](render.ts).
