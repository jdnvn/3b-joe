Deletes a message from the mailbox.

`POST /inbox-delete` with body `{ "id": <number> }` removes the row from the
SQLite mailbox mounted read-write at `/storage/mailbox`. Responds `200` with
`{ "id": <number>, "deleted": true }`, or `404` if no such message exists.

See [script.ts](script.ts). The mailbox is read by [the Inbox API](<../Inbox API/script.ts>).
