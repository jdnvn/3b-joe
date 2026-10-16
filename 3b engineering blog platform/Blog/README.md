React single-page app served at `/engineering` (space members only). Black background, white text, one type scale, hairline rules — no accent colour and no ornament.

- `/` — list of posts: title, date, one-line excerpt.
- `/p/:slug` — the post, markdown rendered client-side with `marked`, plus edit and delete.
- `/write` — paste or type markdown, drag in a `.md` file, or use the upload link; toggle preview and publish. `?slug=` loads an existing post for editing.

The app renders immediately and fetches from [Posts API](<../Posts API/README.md>) at `${window.__ROUTE_PATH__}/api/posts`, which is branch-aware.

`logo.svg` is the original 3b mark, taken from the earliest commit of `logo.svg` in `tines/3b`. It is imported as text at build time, inlined in the header via `currentColor`, and reused as the favicon in `render.ts`. It has no intrinsic width or height so the header controls its size.
