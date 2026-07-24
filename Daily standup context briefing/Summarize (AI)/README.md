Turns the gathered Slack JSON into a concise, standup-ready briefing using Claude.

**Trigger.** Runs on output from [Gather Slack activity](<../Gather Slack activity/script.ts>).

**Model.** Claude Sonnet 4.5 via the Anthropic Messages API (`POST /v1/messages`), streamed (SSE) to stay well under the step timeout on large windows. Auth is injected by the connected Anthropic app; the connector's base URL already includes `/v1`.

**Output.** `{ text }` where `text` is Slack mrkdwn: *Top things to know*, a section per active channel, and *Questions to raise / threads to follow*. If the window had no messages, it emits a short "quiet morning" note. The prompt is in `SYSTEM` in [script.ts](script.ts).
