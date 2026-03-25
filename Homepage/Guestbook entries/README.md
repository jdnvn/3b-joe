Returns the guestbook entries. **Route:** `GET /guestbook/entries` (space-authenticated).

Reads the SQLite database at `/storage/guestbook/guestbook.db` (volume `guestbook`, mounted `:ro`) and returns the 100 most recent entries newest-first as `{ "entries": [{ id, name, message, created_at }], "total": n }`. Before anyone signs, the DB doesn't exist yet and it returns an empty list.

Writes happen in [the Guestbook sign step](<../Guestbook sign/script.ts>).
