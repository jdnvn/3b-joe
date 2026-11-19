A personal site whose blog is published from an Obsidian vault in the private GitHub repo `jdnvn/blog`.

- **Sync** runs every 5 minutes in Live. When the repo's default branch has a new commit, it reads Markdown files in `Blog/` with `publish: true` frontmatter, converts Obsidian links and image embeds, and writes a snapshot of posts and images to the `blog-site` volume.
- **Blog** serves `/blog` publicly, rendering the post index and each post's own page at `/blog/<slug>` on the server from that snapshot.
- **Home** serves `/` with a short welcome and links to the blog and GitHub.

Both pages share a visitor-selectable color theme (Moss by default, plus Sand, Tide, Clay and Dusk), each pairing a quiet palette with a soft complementary color for links and small details, saved in the browser, show a random zen ASCII scene in the corner, and play small synthesized sounds when links and the theme picker are clicked. Links between the site's pages swap the next page in place rather than reloading, which keeps the audio awake so clicks sound instantly.

Git is the only source of posts: to write, add a note to `Blog/` in the vault, set `publish: true`, and push (for example with the Obsidian Git plugin). Unpublishing or deleting a note removes it on the next sync. Frontend URLs are derived from `_3B_WORKFLOW_BASE_URL` at runtime, preserving draft isolation.
