Delivers a pre-standup briefing as a Slack DM every weekday morning, so you walk into your 9:00 AM ET standup already caught up on what the Irish team and early-rising US colleagues did overnight.

**Trigger.** [Gather Slack activity](<Gather Slack activity/script.ts>) runs on a cron at 12:45 UTC, Monday–Friday. That's 8:45 AM US Eastern during daylight saving (most of the year); in winter it lands at 7:45 AM EST, so nudge the cron to `45 13 * * 1-5` if you want it exactly at 8:45 year-round.

**The flow.**
1. **Gather** reads the last window of messages (and thread replies) from `#3b-core-team`, `#3b-eng-chatz`, `#3b-builders`, and `#3b-feedback`, resolving user and channel mentions to names. The window runs from **6 PM ET the previous working day** to now (Monday reaches back to Friday evening). Output is structured JSON.
2. [Summarize (AI)](<Summarize (AI)/script.ts>) sends that to Claude (Sonnet 4.5, streamed) and produces a skimmable Slack-mrkdwn briefing: top things to know, a section per active channel, and open questions/threads to follow.
3. [Deliver DM](<Deliver DM/script.ts>) looks up your Slack user by email and DMs you the briefing.

**Connectors.** Slack (Gather + Deliver) and Anthropic (Summarize).

**Side effects.** Read-only against Slack channels; the only write is the DM to you. Gather auto-joins the public channels it needs.

**Common changes.**
- Channels: edit `CHANNELS` in [Gather Slack activity/script.ts](<Gather Slack activity/script.ts>).
- Recipient: edit `TARGET_EMAIL` in [Deliver DM/script.ts](<Deliver DM/script.ts>).
- Window start / schedule: `windowStartMs` in Gather and the `cron` in its config.toml.
- Briefing style: the `SYSTEM` prompt in [Summarize (AI)/script.ts](<Summarize (AI)/script.ts>).
