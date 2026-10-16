Semantic search over the indexed transcripts. `GET /dwarkesh-search?q=…` embeds the query with OpenAI `text-embedding-3-small` (512 dimensions, matching the index) and scores it by cosine similarity against every stored passage in the `dwarkesh_transcripts` volume, which is mounted read-only.

Query parameters:

- `q` — the search query. Omit it to get the index status instead: the list of indexed episodes and total passage count.
- `limit` — number of passages to return (default 12, max 50).
- `episode` — restrict the search to one episode slug.

Each result carries the passage text, speaker, chapter title, chapter timestamp, the Substack post URL, and a YouTube link seeked to the chapter start. Consumed by [Dwarkesh search](<../Dwarkesh search/App.tsx>).
