The Gatekeeper console, served at `/gatekeeper` — the just-in-time privileged access app that replaces an access-governance subscription.

Four tabs:

- **Review queue** — pending requests, each with a risk ring, the model's summary, its findings, and approve/deny controls. The approve button is pre-filled with the recommended window, not the requested one. Self-approval is blocked in the UI and again in the API.
- **Active grants** — who currently holds what, with time remaining and a revoke-now button.
- **Request access** — the requester's form. System, level, hours, ticket, and a justification the risk engine reads.
- **Audit** — every event in order, plus closed requests and a link to the access-review CSV.

Data comes from [`/gatekeeper/data`](<../Gatekeeper read/script.ts>); every mutation posts to [`/gatekeeper/submit`](<../Gatekeeper write/script.ts>). The page refreshes on a single 15-second loop, so a request that is still being scored shows an "AI" placeholder and fills in when the score lands.

Identity comes from the platform: the read API reports the authenticated caller and the write API stamps it on every record, so there is no login to build. Source is [App.tsx](App.tsx) with the fetch helpers in [api.ts](api.ts).
