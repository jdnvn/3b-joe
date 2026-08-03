The PictoChat room UI, served at `/pictochat` (space members only).

A React app with a drawing canvas (pen/eraser, four pen sizes, palette), a nickname field, and a scrolling board of message bubbles. Posts and polling both go to [the Messages API step](<../Messages API/script.ts>) at `/pictochat-messages`; new messages are fetched every 3 seconds.

Drawings are captured as PNG data URIs from the canvas. See [App.tsx](App.tsx).
