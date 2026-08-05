Read-only mailbox API at `GET /inbox-api` (space-authenticated). Reads the `mailbox` volume mounted read-only.

- `GET /inbox-api` → `{ messages: [...summaries], unread, total }` — newest first, with a 160-char body `preview`.
- `GET /inbox-api?id=<id>` → `{ message: {...full message including body} }`, or `404` if missing.

Returns an empty inbox if no mail has been received yet (database not created). Consumed by [the Inbox UI](<../Inbox UI/App.tsx>).
