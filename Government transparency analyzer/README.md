Scrapes newly released US government documents, has Claude analyze each one for evidence of illegal or questionably legal government conduct, indexes everything into a semantic (vector) search store, and presents findings on a browsable dashboard with an "Ask the archive" AI chat.

## Flow

[Fetch new documents](<Fetch new documents/script.py>) (manual trigger) fans out to:
- [Analyze documents (AI)](<Analyze documents (AI)/script.ts>) — self-loops, 3 docs per run, until the backlog is analyzed
- [Index documents](<Index documents/script.ts>) — self-loops, chunking and embedding documents into the vector store

The analyzer also links to the indexer so scanned PDFs get indexed once their analysis exists. The [Dashboard](Dashboard/App.tsx) at `/foia-dashboard` reads findings via the [Findings API](<Findings API/script.ts>) at `/foia-api` and chats with [Ask documents (AI Agent)](<Ask documents (AI Agent)/agent.ts>) at `/foia-ask`.

## Sources

- FBI Vault "recently added" RSS (vault.fbi.gov)
- NARA JFK 2025 release page (archives.gov) — scanned PDFs, analyzed directly by Claude
- Internet Archive (archive.org, OCR text): CIA and NSA declassified material, plus topic hunts for MKUltra, UFOs/Project Blue Book, the JFK assassination, and the 9/11 Commission. Per-query cursors page deeper into results on every run.
- Presidential documents via the Federal Register API (the White House itself is FOIA-exempt)

cia.gov, nsa.gov, and MuckRock block automated access (Akamai/Cloudflare), so the Internet Archive is used for CIA/NSA coverage. Files over 80MB are skipped.

## Storage

The `foia` volume holds `foia.db` (SQLite: documents, chunks with OpenAI text-embedding-3-small vectors, scraper cursors), extracted text under `text/`, and trimmed scanned PDFs under `pdf/`. Fetch, analyze, and index steps are exclusive writers; the API and agent read it read-only.

## Operations

- Run "Fetch new documents" to pull up to 15 new documents per source within a ~220s budget (it stops cleanly and continues where it left off next run — repeat runs to grow the archive).
- Analysis uses claude-sonnet-5 (Anthropic connector); embeddings use OpenAI; the ask agent uses claude-opus-5 with search tools.
- To add a source or topic, add a scraper or an Internet Archive query in <Fetch new documents/script.py>.
