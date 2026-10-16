Read-only API for Gatekeeper at `GET /gatekeeper/data`, contract in [api.json](api.json).

Serves the whole console payload in one response: the system catalogue, every request joined to its system, the audit trail, and the derived programme statistics (pending count, live grants, grants expiring within four hours, median time to decision, count of grants ended automatically).

`?format=csv` returns the access-review export instead — one row per request with requester, system, level, status, risk band, window, approver, and justification. That file is the artefact auditors ask for during an access review.

Reads `/storage/gatekeeper/db.sqlite` through a read-only mount, so it can never modify state and never blocks a writer. If the database does not exist yet it returns `initialised: false` with empty collections rather than failing — run [Seed demo data](<../Seed demo data/script.ts>) to create it.
