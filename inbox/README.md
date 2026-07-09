An email client for a Gmail account. The client mirrors your Gmail INBOX over IMAP into a local SQLite mailbox, renders it in a two-pane web reader, and can send mail via SMTP. It also stores anything forwarded to its own `inbox@` address.

**Triggers**
- `GET /inbox` → [Inbox UI](<Inbox UI/App.tsx>), the browser-facing reader (entry point).
- `GET /inbox-sync` → [Sync Gmail](<Sync Gmail/script.ts>), called by the UI on open and on manual refresh.
- Inbound email to the `inbox@` address → [Receive email](<Receive email/script.ts>) (full address depends on operator config).

**The flow**
[Sync Gmail](<Sync Gmail/script.ts>) connects to `imap.gmail.com`, pulls the ~50 most recent `INBOX` messages, and upserts them into a SQLite database (`inbox.db`) on the `mailbox` volume, keyed by Gmail UID so re-syncs don't duplicate. [Receive email](<Receive email/script.ts>) does the same for messages forwarded to the `inbox@` address. The [Inbox UI](<Inbox UI/App.tsx>) renders a two-pane reader that loads messages from [Inbox API](<Inbox API/script.ts>) (read-only), triggers [Sync Gmail](<Sync Gmail/script.ts>), posts read/unread changes to [Mark read](<Mark read/script.ts>), deletions to [Delete email](<Delete email/script.ts>), and composes/replies through [Send email](<Send email/script.ts>).

**Gmail sync is a read-only mirror**
The IMAP sync only reads from Gmail. Marking read or deleting in the UI affects the local mirror only — it does not change your Gmail account.

**Storage**
All state lives in the `mailbox` volume. Writes come from `Sync Gmail`, `Receive email`, `Mark read`, and `Delete email`; reads go through the read-only `Inbox API` so they parallelize. The database uses rollback-journal mode so the read-only mount can open it.

**External services & connectors**
- IMAP connector (`imap` app) on [Sync Gmail](<Sync Gmail/script.ts>) — reads Gmail via `IMAP_HOST`/`IMAP_PORT`/`IMAP_USERNAME`/`IMAP_PASSWORD`/`IMAP_TLS`.
- SMTP connector (`smtp` app) on [Send email](<Send email/script.ts>) — sends via Gmail SMTP.

**Auth & side effects**
The `/inbox` UI is tenant-authenticated; the API routes are space-authenticated. Sending mail via SMTP is the one outbound side effect; Gmail sync is read-only.
