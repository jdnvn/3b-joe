A nostalgic, 2000s-style instant messenger web app inspired by classic AIM.

- [AIM App](<AIM App/README.md>) — the React UI at route `/aim`: sign-on screen, a pixel-faithful AIM 5.x buddy list (icons cropped from a screenshot of the real client), draggable IM windows, chat rooms, profiles, info, warn/block, away messages, retro sounds.
- [AIM API](<AIM API/README.md>) — JSON API at route `/api` backed by SQLite in the `aim-data` volume (users, sessions, buddies with groups, messages, blocks, chat rooms).

Accounts, buddy lists, profiles, block lists, warning levels, and message history persist in the volume. The UI polls the API every 4 seconds for presence and new messages. Both routes are `public`; draft access is still limited to space members until published.

Assets: the toolbar icons, AIM wordmark, logo banner and AOL globes are cropped in the browser from [AIM App/aim-client.png](<AIM App/aim-client.png>), a screenshot of the original client; the sign-on/titlebar logo is the early-2000s AIM logo from Wikimedia Commons (public domain), stored in [AIM App/logo.svg](<AIM App/logo.svg>); the sounds (imrcv, imsend, dooropen, doorslam) are streamed in the browser from the Internet Archive (archive.org/details/AIMSounds), for personal, non-commercial use.
