The order-of-record writer: turns a paid Stripe Checkout session into rows in the store database, then hands it to the printer.

**Trigger:** `POST /store-stripe-events` — the Stripe webhook endpoint, subscribed to `checkout.session.completed`. The route is protected by an unguessable `external_id`; copy the full URL from the Links page when configuring Stripe.

The event body is treated as a **hint only**. Every value written comes from re-reading the session through the authenticated Stripe API (`GET /v1/checkout/sessions/{id}?expand[]=line_items`), so a forged POST to this route cannot invent an order and no webhook signing secret is needed.

Then it:

- Skips sessions whose `payment_status` is not `paid`.
- Skips sessions already recorded, so Stripe's at-least-once redelivery cannot double-count revenue.
- Writes the order, its line items and the shipping address in one SQLite transaction on the `store` volume as an exclusive writer.

Nothing is decremented — the shirts are printed to order, so there is no inventory to move.

Its response body doubles as the input to [Submit to Printful](<../Submit to Printful/script.ts>), carrying `sessionId` and the `origin` this request arrived on (which that step uses to build absolute print-file URLs). Only the `recorded` path includes them, so ignored, unpaid and duplicate events never re-trigger fulfilment.

If the cart metadata is missing (a session created outside the storefront), the line items are recorded from Stripe's own data and cannot be mapped to Printful variants — fulfilment will fail loudly for that order, which is the right outcome.

A failed Stripe lookup exits non-zero so the run shows as failed and Stripe retries the delivery.
