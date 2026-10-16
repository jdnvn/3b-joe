An internal engineering blog for 3b. Pure black background, off-white text, a single system typeface with monospace for metadata, and nothing else — deliberately unlike the Tines brand. The mark is the original 3b logo, recovered from the earliest commit of `logo.svg` in `tines/3b` (before the April 2026 rebrand).

**Flow**

- [Blog](<./Blog/README.md>) serves the reading and writing UI at `/engineering`.
- [Posts API](<./Posts API/README.md>) serves `/engineering/api/posts` and stores posts as markdown in SQLite on the `blog` volume.

Both routes use `route_auth = "space"`, so only members of this space can read or publish.

**Common changes**

- Colours and typography: `Blog/globals.css` (`@theme` block).
- Landing copy: `Blog/Index.tsx`.
- Post fields, slugs, excerpts, reading time: `Posts API/script.ts`.
