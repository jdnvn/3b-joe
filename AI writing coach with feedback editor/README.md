A personal writing coach for blog posts. Paste in a freeform (often voice-transcribed) draft or write one in the app, tell it the subject and tone you're going for, and an AI reviewer marks it up like an editor: inline highlights anchored to exact passages, with margin comments flagging vagueness, run-ons, fluff, and places to elaborate or add an example — plus genuine strengths. It never rewrites the piece; it guides. It reads your other saved drafts to calibrate to your voice.

Steps:
- [Blog editor](<Blog editor/README.md>) — React app at `/blog-coach` (space-private): draft list, editor, and the feedback viewer.
- [Drafts API](<Drafts API/README.md>) — CRUD for drafts and reviews at `/api/drafts`, stored in SQLite on the `blog` volume, keyed per authenticated user.
- [Review draft (AI)](<Review draft (AI)/README.md>) — `/api/review` calls Claude with the draft, its subject/tone, and up to 3 earlier drafts for voice calibration, then stores and returns structured comments.

To tune feedback style, edit the system prompt in <Review draft (AI)/script.ts>.
