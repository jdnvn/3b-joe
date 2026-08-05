An AI-native Contract Lifecycle Management (CLM) tool for legal teams and solo practitioners. You operate it by chatting with **Counsel**, a Claude-powered agent that drafts, stores, reads back, risk-analyzes, and exports legal documents. State lives in a shared `clm` named volume (SQLite database + stored files), so every step sees the same documents.

**Entry point** — open [`/clm`](<Legal Chat/config.toml>) (the **Legal Chat** webpage, space-only). A two-pane desk: chat on the left, a Document Vault on the right.

**The flow**
- You type a request (or pick a suggestion). The browser POSTs it to the **Agent** route `/clm-agent`.
- The Agent runs a bounded Claude tool-use loop. Claude writes/analyzes the legal text itself and calls tools to persist it: `list_documents`, `get_document`, `save_document`, `update_document`, `build_docx`. It returns a chat reply plus the refreshed document list.
- Uploads go to the **Documents API** route `/clm-docs?action=upload` — the file is stored in the volume and its text extracted (`.docx` via `mammoth`, `.txt`/`.md` directly; `.pdf` is stored but not yet extracted).
- Any document can be exported by hitting the **Download** route `/clm-download?id=…`, which renders the stored markdown to a real `.docx` on demand.

**Connectors** — the [Agent](<Agent/script.ts>) uses the **Anthropic** connector (Claude). No keys live in code.

**Side effects** — read/write to the `clm` volume only; no external systems are modified and nothing is emailed or sent out.

**Auth** — every route is space-only (a member session cookie or API key). Nothing is public.

**Common changes**
- Agent behavior / tools — [`Agent/script.ts`](<Agent/script.ts>) (system prompt + `tools` + `runTool`).
- Upload handling / text extraction — [`Documents API/script.ts`](<Documents API/script.ts>).
- `.docx` formatting — [`Download/script.ts`](<Download/script.ts>) (`markdownToDocx`).
- UI / styling — [`Legal Chat/App.tsx`](<Legal Chat/App.tsx>).

**Deferred (phase 2):** inbound email ingestion + auto-analysis, PDF text extraction, e-signature/approval routing.
