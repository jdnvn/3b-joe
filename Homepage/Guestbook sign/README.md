Records a guestbook signing. **Route:** `POST /guestbook/sign` (space-authenticated).

Expects a JSON body `{ "name": string, "message": string }`. Name is clipped to 40 chars, message to 280; both are required. Appends a row to the SQLite database at `/storage/guestbook/guestbook.db` (volume `guestbook`, mounted read-write — this is the only writer) and returns `{ "ok": true, "total": <count> }`.

The matching reader is [the Guestbook entries step](<../Guestbook entries/script.ts>).
