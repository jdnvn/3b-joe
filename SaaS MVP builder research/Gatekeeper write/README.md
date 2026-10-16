The only step that mutates Gatekeeper state. `POST /gatekeeper/submit`, contract in [api.json](api.json).

Three actions:

- `submit` — validates the system, that the level is one the system actually declares, the duration, and that the justification is substantive; inserts a pending request; returns `request_for_scoring`, which flows to [Gatekeeper risk score](<../Gatekeeper risk score/script.ts>).
- `decide` — approve or deny a pending request. Approvers may shorten the window; the grant's `expires_at` is computed here. Requesters cannot approve their own request (HTTP 409), and a request that has already been decided cannot be decided again.
- `revoke` — end a live grant immediately.

The requester and approver are always the platform's authenticated caller, never a value from the body. Every action appends to the `audit` table in the same transaction as the change.

Mounts the `gatekeeper` volume as an exclusive writer, so overlapping requests serialise rather than corrupting the database. The step does no network calls, so it holds that lock for milliseconds — the model call happens downstream, outside the lock. Schema lives in [schema.ts](schema.ts).
