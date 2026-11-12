Three independent React frontends: Home serves `/` with Joe Donovan and a link to `/blog`; Blog serves `/blog` with a title/date index and hash-linked continuous reading view; Editor serves `/blog-editor` for space members. Blog and Editor call the space-protected API at `/blog-api`, which stores posts in `blog-posts`. Home makes no API calls.

Frontend URLs are derived from `_3B_WORKFLOW_BASE_URL` at runtime, preserving draft isolation. There are no frontend-to-API workflow links. Both frontends use the current React template, Tailwind 4 and safe Markdown rendering.

Known access limitation: the blog shell is public in Live, but its API requires space membership. Anonymous reading requires a separately authorized public read-only endpoint; this migration does not expose drafts or write access publicly.
