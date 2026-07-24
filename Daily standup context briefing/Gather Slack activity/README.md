Fetches recent activity from the tracked 3B Slack channels and emits it as structured JSON for the summarizer.

**Trigger.** Cron `45 12 * * 1-5` (12:45 UTC, weekdays ≈ 8:45 AM ET during DST). Cron only fires on the published version — run manually to test a draft.

**Channels.** `#3b-core-team`, `#3b-eng-chatz`, `#3b-builders`, `#3b-feedback` (see `CHANNELS`). The step auto-joins public channels; a private channel needs the Slack app invited manually and is reported with an `error` field instead of failing the run.

**Window.** From 6 PM ET the previous working day (Monday reaches back to Friday) up to now, via Slack's `conversations.history` `oldest` parameter. Thread replies within the window are pulled with `conversations.replies`. User/channel mentions are resolved to names and long messages truncated to 600 chars.

**Output.** `{ windowStart, windowStartEt, generatedAt, totalMessages, channels: [{ name, messages: [{ author, time, text, replies? }] }] }`.

Uses the Slack Web API (`conversations.list`, `users.list`, `conversations.join`, `conversations.history`, `conversations.replies`).
