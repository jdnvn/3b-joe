Inbound email trigger. Mail sent to the `inbox@` address (the full deliverable address depends on operator config) arrives on stdin as a raw [RFC 822](https://www.rfc-editor.org/rfc/rfc822) message.

This step parses the `From`, `To`, `Subject`, and `Date` headers plus the body, then **inserts the message** into the SQLite database at `/storage/mailbox/inbox.db` on the `mailbox` volume (mounted read-write here). New messages default to unread.

The stored row is also echoed as JSON on stdout, so you can link this step to downstream automations (notify, auto-reply, classify) later.

See [the Inbox UI](<../Inbox UI/App.tsx>) for the reader and [the Inbox API](<../Inbox API/script.ts>) for how messages are served.
