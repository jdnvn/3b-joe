JSON API at `/engineering/api/posts` (space members only), backed by `posts.db` on the `blog` volume, mounted with exclusive concurrency because every write touches the same database.

- `GET` — all posts as summaries, newest first.
- `GET ?slug=…` — one post including its markdown body.
- `POST` — publish or update. Body: `{ markdown, title?, slug?, author?, tags? }`. Title falls back to the first `# heading`; the slug is derived from the title unless supplied, and re-posting the same slug updates in place while preserving `published_at`. Author falls back to the caller's `x-3b-authenticated-email`. Excerpt and reading time are derived from the body.
- `DELETE ?slug=…` — remove a post.
