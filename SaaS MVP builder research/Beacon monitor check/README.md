Scheduled every five minutes (`*/5 * * * *`). Fetches each component that has a `monitor_url` and records whether it answered and how long it took.

Requests run in parallel with a 15-second timeout each; a non-2xx response or a network failure both count as a failure, with the reason captured. The demo components point at `https://example.com/` — repoint them at your real health endpoints in the `components` table.

The volume is mounted **read-only** here on purpose: this step makes slow network calls, so it must not hold the write lock. Results flow to [Beacon monitor record](<../Beacon monitor record/script.ts>), which writes them.
