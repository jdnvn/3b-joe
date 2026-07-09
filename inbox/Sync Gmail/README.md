Pulls your real Gmail INBOX into the shared mailbox so the reader works as a live email client.

**Trigger**
`GET /inbox-sync` (space-authenticated). Called by the [Inbox UI](<../Inbox UI/App.tsx>) when the app loads and when you hit refresh.

**What it does**
Connects to `imap.gmail.com` over IMAP (credentials injected by the IMAP connector as `IMAP_HOST`, `IMAP_PORT`, `IMAP_USERNAME`, `IMAP_PASSWORD`, `IMAP_TLS`), fetches the ~50 most recent `INBOX` messages, parses each with [`mailparser`](https://nodemailer.com/extras/mailparser/), and upserts them into the SQLite mailbox (`inbox.db`) on the `mailbox` volume, keyed by Gmail UID so re-syncs don't duplicate. The `\Seen` IMAP flag seeds each message's read state on first insert.

**Read-only mirror**
This is a one-way mirror: it reads from Gmail but never writes back. Marking read or deleting in the UI only affects the local copy, not your Gmail account.

**Output**
JSON summary: `{ ok, fetched, inserted, total }`.
