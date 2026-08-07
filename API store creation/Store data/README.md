The store's public read API, backed by the `store` volume mounted read-only.

**Trigger:** `GET /store-data` (public route, `route_type = "api"`). Called by the [Storefront](../Storefront/App.tsx) on load.

Two responses from one route:

- No query string — the catalogue: active products in display order, each with its sizes, per-size prices, an `available` flag and the design's print-file id and digest (which the storefront uses to render the shirt preview). Variants with no Printful variant id are omitted, so the shop can never offer something the printer cannot make.
- `?order=<stripe_session_id>` — a single order summary (items, total, status, tracking) used by the confirmation page after Stripe redirects the customer back. Returns `404` until [Record order](<../Record order/script.ts>) has processed the webhook, which is why the confirmation page polls.

The order lookup is keyed on the Stripe session id, which is long and unguessable, and deliberately omits the customer's email and address so a leaked link cannot expose personal data.

The contract is described in [api.json](api.json).
