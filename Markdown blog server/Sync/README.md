Runs every 5 minutes in Live and mirrors published posts from the GitHub repo `jdnvn/blog` into the `blog-site` volume.

- Checks the default branch's latest commit and exits immediately when nothing changed.
- Reads Markdown files under `Blog/` (including subfolders). A note is published only when its frontmatter has `publish: true`; optional `title`, `date` (or `created`), and `slug` override the defaults (file name, first-published time, slugified title).
- Converts Obsidian syntax: `![[image.png]]` and relative `![](image.png)` become images resolved anywhere in the vault, `[[Other post]]` becomes a link when that note is published (plain text otherwise), embeds of unpublished notes are dropped, and `%% comments %%` are removed. Code blocks are left as written.
- Writes `site.json` (published posts plus a per-file cache keyed by blob SHA, so unchanged notes aren't re-downloaded) and referenced images as `assets/<blob sha>.<ext>`, deleting images no longer referenced. Images over 20 MB are skipped.
- Uses the Joe GitHub connector. Produces no stdout, so nothing runs downstream. An overlapping run that loses a volume conflict is harmless; the next run catches up.
