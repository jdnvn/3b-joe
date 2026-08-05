Builds and streams a Microsoft Word (`.docx`) file for a stored document on demand. Triggered by HTTP `GET /clm-download?id=…` (space-only) — used by the chat UI's "Download .docx" links and the Agent's `build_docx` tool.

Reads the document's markdown from the shared `clm` volume and converts it to `.docx` with the [`docx`](https://www.npmjs.com/package/docx) library (`markdownToDocx`): `#`/`##`/`###` headings, `-`/`*` bullets, numbered clauses, and `**bold**`. Responds with the binary file and a `Content-Disposition: attachment` header.
