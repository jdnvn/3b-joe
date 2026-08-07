Sends a paid order to Printful for printing and drop-shipping, straight to the customer.

**Trigger:** linked from [Record order](<../Record order/script.ts>), which passes `{ "sessionId", "origin" }` once a Stripe session has been written to the database. [Admin actions](<../Admin actions/script.ts>) triggers it again with `{ "sessionId", "resubmit": true }` when someone retries a failed order.

**Configuration.** `STORE_ID` at the top of [script.ts](script.ts) is the numeric id of the Printful store that fulfils the orders (Printful dashboard → Settings → Stores). Every Printful order endpoint is scoped to a store and the tokens Printful issues do not resolve one implicitly, so this must be set — the step fails with a clear message if it is empty. It is configuration, not a credential; authentication comes from the Printful connector.

What it does:

1. Reads the order, its line items and the shipping address from the `store` volume.
2. Maps each line to its `variants.printful_variant_id` and the product's print file, refusing to guess — an unmapped line fails the order rather than printing the wrong garment.
3. `POST /v2/orders` creates the order as a draft, and its id is recorded immediately, so a Printful draft can never exist without this workflow knowing about it.
4. **Reads the draft back and checks every line has its artwork.** Printful accepts an order and silently drops a placement whose print file it could not download — the result is a blank garment that costs the same to print and ship. When that happens this step deletes the draft and fails; it never confirms an order it has not seen artwork on.
5. When `CONFIRM` is `true`, it polls the order until Printful has finished costing it, then `POST /v2/orders/{id}/confirmation` releases it into production. The v2 API cannot create an already-confirmed order, which is why this is two calls. Set `CONFIRM = false` to leave orders as drafts you approve by hand — worth doing while experimenting, since **Printful has no sandbox**.
6. Stores `printful_order_id` and `printful_status` on the order, or `printful_status = 'failed'` with the error text.

Artwork is referenced by absolute URL to the public [Print file](<../Print file/script.ts>) route, with the design digest as a cache-buster so a redesign never prints stale art. Printful fetches those URLs from its own servers, so **the route must be published** — on a draft branch it answers `401` and every submission fails the artwork check above.

`external_id` is a hash of the Stripe session id plus a per-attempt suffix. Printful caps that field at 32 characters, shorter than a Stripe session id, and reserves each value permanently even for deleted orders — so attempts cannot share one. Duplicate submission is instead prevented by the `printful_order_id` check at the top of this step, which is safe because the step is the exclusive writer of the `store` volume.

A failure exits non-zero — a paid order that never reached the printer has to be visible in the run history — and `retry_seconds` retries it three times over about 85 seconds before giving up. Each attempt cleans up its own draft, so retries cannot leave half-made orders behind.
