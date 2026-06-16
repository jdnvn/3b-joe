Increments and returns the visitor counter. **Route:** `GET /guestbook/hit` (space-authenticated).

Bumps a single integer stored in the `counter` table of the SQLite database at `/storage/guestbook/guestbook.db` (volume `guestbook`, read-write) and returns `{ "count": n }`. Called once per homepage load by [the Homepage step](<../Homepage/App.tsx>).
