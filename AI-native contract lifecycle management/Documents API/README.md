Document store API. Triggered by HTTP on `/clm-docs` (space-only), dispatched by the `action` query param. Reads/writes the shared `clm` volume (SQLite + `files/`).

| Request | Action |
|---------|--------|
| `GET /clm-docs?action=list` | List document metadata |
| `GET /clm-docs?action=get&id=…` | Full document incl. text |
| `POST /clm-docs?action=upload` | Store an uploaded file |

Upload body: `{ filename, title?, contentBase64 }`. The file is written to the volume and its text extracted — `.docx` via [`mammoth`](https://www.npmjs.com/package/mammoth), `.txt`/`.md` directly, `.pdf` stored but not yet extracted (phase 2). The extracted text is what the Agent reads when reviewing a counterparty draft.
