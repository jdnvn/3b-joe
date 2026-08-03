A private morning briefing for Joe: today's calendar, the GitHub work waiting on you, and a short Claude-written summary of what actually matters — all on one page.

**Triggers**

- `GET /briefing` — the dashboard ([Briefing page](<Briefing page/README.md>)), space-authenticated.
- `0 12 * * *` — [Build briefing](<Build briefing/README.md>) rebuilds the briefing each morning (12:00 UTC) on the published version.
- `POST /briefing-refresh` — on-demand rebuild from the page's refresh button.

**The flow**

Build briefing pulls today's events from Google Calendar and three GitHub searches (review requests, your PRs, assigned issues), asks Claude for a headline / summary / priorities, and stores the whole record on the `briefing` volume. The page renders instantly and fetches that record from `GET /briefing-data`.

**External services** — Google Calendar (read), GitHub search (read, TinesEng OAuth), Anthropic Messages API. Nothing is written to any external system; the only side effects are the stored briefing file and the Claude call.

**Common changes** — delivery time: `cron` in [Build briefing/config.toml](<Build briefing/config.toml>); what gets collected or how Claude is prompted: [Build briefing/script.ts](<Build briefing/script.ts>); layout and styling: [Briefing page/App.tsx](<Briefing page/App.tsx>).
