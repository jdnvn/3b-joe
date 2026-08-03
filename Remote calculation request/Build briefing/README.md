Assembles the morning briefing and stores it for the page to read.

Runs on a schedule (`cron = "0 12 * * *"`, 12:00 UTC) and also whenever [Refresh briefing](<../Refresh briefing/README.md>) is called from the page's refresh button.

What it gathers:

- **Google Calendar** — today's events from the `primary` calendar (`GET https://www.googleapis.com/calendar/v3/calendars/primary/events`, `singleEvents=true`, ordered by start time), including attendee count, location, and your own RSVP status.
- **GitHub** (TinesEng OAuth) — `GET /search/issues` three times: open PRs where review is requested from you, your own open PRs (`[preview tenant]` bot PRs filtered out), and open issues assigned to you.
- **Claude** (Anthropic connector, `claude-sonnet-4-5` via the Messages API) — turns all of the above into a headline, a short summary, and a prioritized list.

The combined record is written to `/storage/briefing/latest.json` on the `briefing` volume (exclusive writer). Stdout is a small `{ ok, generatedAt }` acknowledgement.

See [script.ts](script.ts). To change the delivery time, edit `cron` in [config.toml](config.toml); the tone of the briefing lives in the system prompt.
