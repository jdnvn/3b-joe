A nostalgic, 2000s-style instant messenger web app inspired by classic AIM.

- [AIM App](<AIM App/README.md>) — the React UI at route `/aim`: sign-on screen, buddy list, draggable IM windows, away messages, synthesized retro sounds.
- [AIM API](<AIM API/README.md>) — JSON API at route `/api` backed by SQLite in the `aim-data` volume (users, sessions, buddies, messages).

Accounts, buddy lists, and message history persist in the volume. The UI polls the API every 4 seconds for presence and new messages. Routes default to space-only access.

Sharing: [OG Image](<OG Image/README.md>) renders the 1200x630 social preview at the public route `/og.png`, referenced by Open Graph and Twitter meta tags in the app shell.

Assets: the sign-on/titlebar logo is the early-2000s AIM logo from Wikimedia Commons (public domain), stored in [AIM App/logo.svg](<AIM App/logo.svg>); the sounds (imrcv, imsend, dooropen, doorslam) are streamed in the browser from the Internet Archive (archive.org/details/AIMSounds), for personal, non-commercial use.
