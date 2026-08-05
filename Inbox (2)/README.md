A self-contained email inbox. Mail sent to the inbox address is parsed, stored, and browsable in a web reader.

**Triggers**
- Inbound email to the `inbox@` address → [Receive email](<Receive email/script.ts>) (full address depends on operator config).
- `GET /inbox` → [Inbox UI](<Inbox UI/App.tsx>), the browser-facing reader (entry point).

**The flow**
[Receive email](<Receive email/script.ts>) parses each RFC 822 message and inserts it into a SQLite database (`inbox.db`) on the `mailbox` volume. The [Inbox UI](<Inbox UI/App.tsx>) renders a two-pane reader that loads messages from [Inbox API](<Inbox API/script.ts>) (read-only) and posts read/unread changes to [Mark read](<Mark read/script.ts>) and deletions to [Delete email](<Delete email/script.ts>) (both read-write).

**Storage**
All state lives in the `mailbox` volume. Writes are concentrated in `Receive email`, `Mark read`, and `Delete email`; reads go through the read-only `Inbox API` so they parallelize. The database uses rollback-journal mode so the read-only mount can open it.

**Auth & side effects**
The `/inbox` UI is tenant-authenticated; the API routes are space-authenticated. The workflow is self-contained — no external services or connectors. It only reads and writes its own mailbox volume.
