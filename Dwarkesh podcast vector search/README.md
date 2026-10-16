Semantic ("vector") search across the full Dwarkesh Podcast archive. Instead of keyword search, a question is embedded and compared against every transcript passage, so results match on meaning: ask "what remains scarce after AGI" and you land on the exact stretch of conversation, with a link to the transcript and a YouTube link seeked to that chapter.

**How it runs**

- [Index episodes](<Index episodes/script.ts>) runs daily at 07:00 UTC. It pages the Substack archive API, indexes any episode it hasn't seen, and stores passages plus embeddings in the `dwarkesh_transcripts` volume — one directory per episode, so re-indexing one episode never touches another. It handles up to 20 episodes per run and reports how many remain, so a first-time backfill is a matter of running it a few times.
- [Search transcripts](<Search transcripts/script.ts>) serves `GET /dwarkesh-search`: it embeds the query and cosine-ranks it against every stored passage, reading the volume read-only. With no `q` it returns the index status instead.
- [Dwarkesh search](<Dwarkesh search/App.tsx>) is the page at `/dwarkesh`, which calls that endpoint from the browser.

Both routes are restricted to members of this space.

**Current state**

136 posts in the archive; 105 have transcripts or written essays indexed (~6,100 passages). Older 2021–2022 episodes were published with show notes only — those are recorded as `no-transcript` and skipped by search rather than being re-fetched every day.

**External services**

Substack's public JSON API for the archive and post bodies (no credentials), and OpenAI `text-embedding-3-small` at 512 dimensions via the connected OpenAI key. Nothing is written outside this workflow's own volume.

**Common changes**

- Chunk size, chapter/speaker parsing, and what counts as a transcript: [Index episodes/transcript.ts](<Index episodes/transcript.ts>). Bump `INDEX_VERSION` in [Index episodes/script.ts](<Index episodes/script.ts>) after a parsing change and the daily run will rebuild every episode a batch at a time.
- Result count, filters, and the response shape: [Search transcripts/script.ts](<Search transcripts/script.ts>) and its [api.json](<Search transcripts/api.json>).
- To add a second podcast, the shape to copy is one indexer per source writing episode directories into the volume; search itself is source-agnostic.
