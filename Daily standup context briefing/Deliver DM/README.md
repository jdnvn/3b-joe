Delivers the briefing as a Slack direct message.

**Trigger.** Runs on output from [Summarize (AI)](<../Summarize (AI)/script.ts>) — expects `{ text }`.

Resolves the recipient with `users.lookupByEmail` (`TARGET_EMAIL`, currently `jdonovan@tines.io`), then posts via `chat.postMessage` with link unfurling off. Change `TARGET_EMAIL` to send it elsewhere.
