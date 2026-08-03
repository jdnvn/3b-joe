A PictoChat clone: a shared drawing board where space members sketch a note, add an optional caption, and post it to a room that everyone else sees within a few seconds.

**Triggers.** Two HTTP routes, both space-authenticated:

- `/pictochat` — [the PictoChat step](<PictoChat/App.tsx>) serves the room UI (React canvas + message board).
- `/pictochat-messages` — [the Messages API step](<Messages API/script.ts>) reads and appends messages as JSON.

**The flow.** The page loads standalone and polls the API every 3 seconds. Posting sends a PNG data URI of the canvas plus a nickname and caption; the API appends it to `/storage/pictochat/messages.jsonl` and returns the stored message. The file keeps the last 200 posts, and the UI shows the last 40.

**Storage.** The `pictochat` named volume, mounted as an exclusive writer so simultaneous posts serialize rather than overwrite each other. Drafts get their own copy of the volume, so draft posts don't appear in the live room.

**No external services or connectors.** Everything is self-contained.

To change room capacity or history length, edit `MAX_KEEP` / `MAX_RETURN` in [Messages API/script.ts](<Messages API/script.ts>). To change the palette or canvas size, edit `PALETTE`, `SIZES`, `W`, and `H` in [PictoChat/App.tsx](PictoChat/App.tsx).
