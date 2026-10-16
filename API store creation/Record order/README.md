The order-of-record writer: turns a paid Stripe Checkout session into a row in the `orders` table and decrements stock.

**Trigger:** `POST /store-stripe-events` — the Stripe webhook endpoint, authenticated by `external_id` (an unguessable id in the URL). Subscribe it to **`checkout.session.completed`** in the Stripe dashboard. Any other event type is acknowledged and ignored.

**The webhook body is treated as an untrusted hint.** It is only read for the session id; every value written to the database comes from re-reading the session through the authenticated Stripe API (`GET /v1/checkout/sessions/{id}?expand[]=line_items`). That means a forged POST to this route cannot invent an order, and no webhook signing secret is needed.

Then it:

- Skips sessions whose `payment_status` is not `paid`.
- Skips sessions already recorded, so Stripe's at-least-once redelivery cannot double-count revenue or double-decrement stock.
- Writes the order, its line items, and the shipping address, and decrements `variants.stock` for each purchased variant — all in one SQLite transaction on the `store` volume as an exclusive writer, so concurrent orders cannot corrupt stock counts.

If the cart metadata is missing (a session created outside the storefront), the line items are recorded from Stripe's own data and **stock is left alone**, with a note on stderr.

A failed Stripe lookup exits non-zero so the run shows as failed and Stripe retries the delivery.
