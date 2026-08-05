Counsel — the Claude orchestrator of the CLM. Triggered by HTTP `POST /clm-agent` (space-only); the request body is JSON `{ "message": "...", "conversationId?": "..." }`.

Each request runs a bounded (max 12 iterations) Claude **tool-use loop** in one process. The model drafts/analyzes legal text directly and calls tools to persist and retrieve it:

| Tool | Purpose |
|------|---------|
| `list_documents` | List all stored documents |
| `get_document` | Read a document's full text |
| `save_document` | Persist a newly drafted document (markdown) |
| `update_document` | Save a revised version (snapshots the prior one) |
| `build_docx` | Return a `/clm-download?id=…` link |

State lives in the shared `clm` volume: a SQLite DB (`documents`, `versions`, `conversations`) and the full Anthropic transcript per conversation, so multi-turn chats resume. Uses the **Anthropic** connector (`POST https://api.anthropic.com/v1/messages`, model `claude-sonnet-4-6`); credentials are injected by the proxy.

Response: `{ conversationId, reply, toolsUsed, documents }`.
