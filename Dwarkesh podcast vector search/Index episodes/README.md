Keeps the transcript index up to date. Runs daily at 07:00 UTC (`cron = "0 7 * * *"`) and can also be run manually.

It pages the Substack archive API (`https://www.dwarkesh.com/api/v1/archive`, 12 posts per page, retrying on 429), keeps posts of type `podcast`, and skips episodes already indexed at the current `INDEX_VERSION`. For each remaining episode it fetches the post, extracts the human-edited transcript, splits it into ~1400-character passages, and embeds them with OpenAI `text-embedding-3-small` at 512 dimensions.

Each episode owns its own directory `/storage/dwarkesh_transcripts/<slug>/`, written to a staging directory and published with an atomic rename:

- `meta.json` — title, date, post URL, YouTube video id, passage count, `kind`, `version`
- `chunks.json` — passage text, speaker, chapter title, chapter start time
- `vectors.bin` — unit-normalised `Float32` embeddings, one row per passage

`kind` records what was found: `transcript` for a real transcript, `essay` for Dwarkesh's written posts (which have no speaker turns), and `no-transcript` for early episodes that only carry show notes — those store metadata only, no vectors, and are skipped by search instead of being re-fetched daily.

At most 20 episodes are indexed per run to stay inside the step timeout; the output's `remaining` count says how many are left, so re-run until it is 0 when backfilling. Pass `{"slugs": ["jensen-huang"]}` as input to force specific episodes. The step exits non-zero if any episode failed, after indexing the rest.

Parsing lives in [transcript.ts](transcript.ts). The transcript begins after the post's `Transcript` heading or first chapter heading; chapter headings (`00:16:25 – …`) and inline turn labels (`Dwarkesh Patel 0:02:12`) set each passage's timestamp and speaker; and because some episodes put an entire transcript inside one `<p>` separated by `<br>`, blocks are split on line breaks too. After changing any of this, bump `INDEX_VERSION` in [script.ts](script.ts) so stored episodes are rebuilt.
