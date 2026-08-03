Message store for the PictoChat clone.

Serves `/pictochat-messages` (space-authenticated):

- `GET` — returns `{ messages: [...] }`, the most recent 40 posts, oldest first.
- `POST` `{ nickname, image, text }` — appends a post. `image` is a PNG data URI of the drawing canvas.

Messages are appended to `/storage/pictochat/messages.jsonl` on the `pictochat` volume, mounted as an exclusive writer so concurrent posts can't clobber each other. The file is trimmed to the last 200 lines on write.

See [script.ts](script.ts).
