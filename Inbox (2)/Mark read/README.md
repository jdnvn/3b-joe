Toggles a message's read state. `POST /inbox-mark-read` (space-authenticated) with body `{ "id": <number>, "read": true|false }`. Writes the `mailbox` volume read-write.

Returns `{ id, is_read }` on success, `404` if the id is unknown, `400` on a bad body. Called by [the Inbox UI](<../Inbox UI/App.tsx>) when a message is opened or the read toggle is used.
