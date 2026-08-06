A working merch store — public storefront, real Stripe payments, order records, live inventory, and a back office for packing — built as **Monospace Supply Co.**, a six-product demo brand you can rebrand by editing one array.

**Entry points**

| Route | Who can reach it | What it is |
|---|---|---|
| `GET /store` | public | The shop — [Storefront](<Storefront/App.tsx>) |
| `GET /store-data` | public | Catalogue and order lookup — [Store data](<Store data/script.ts>) |
| `POST /store-checkout` | public | Cart to Stripe session — [Create checkout session](<Create checkout session/script.ts>) |
| `POST /store-stripe-events` | `external_id` | Stripe webhook — [Record order](<Record order/script.ts>) |
| `GET /store-admin` | space members | Back office — [Admin](<Admin/App.tsx>) |
| `/store-admin-api` | space members | Admin read/write — [Admin actions](<Admin actions/script.ts>) |

**The flow.** The storefront loads the catalogue with live stock counts from `/store-data`, keeps a cart in `localStorage`, and posts it to `/store-checkout`. That step re-reads every price and stock level from the database — the browser's numbers are never trusted — refuses anything short of stock with a per-line reason, and opens a Stripe Checkout session that collects a shipping address and offers standard or express delivery, free standard above $75. Stripe takes the payment on its own hosted page and sends the customer back to `/store?status=success`, where the confirmation view polls for the order summary. Meanwhile Stripe delivers `checkout.session.completed` to `/store-stripe-events`, and that step re-reads the session from the Stripe API, writes the order and its line items, and decrements stock. From `/store-admin` you pack the queue and adjust stock levels.

**Data.** One SQLite database at `/storage/store/store.db` on the `store` volume, holding `products`, `variants` (the authoritative stock counts), `orders` and `order_items`. Readers mount it `:ro`; the three writers mount it `concurrency=exclusive` so concurrent orders and admin edits cannot interleave. Draft branches get their own isolated copy, so testing here never touches live data — and a freshly published branch starts empty.

**Setup, in order**

1. Run [Seed catalogue](<Seed catalogue/script.ts>) manually to create the schema and load the products. Nothing works before this.
2. In the Stripe dashboard, add a webhook endpoint pointing at this workflow's `/store-stripe-events` URL (copy it from the Links page — it includes the `external_id`) and subscribe it to `checkout.session.completed`. **Without this, payments succeed but no order is ever recorded.**
3. Check the Stripe connector holds a **test** key while you experiment, and swap it for a live key when you mean it.

**External services.** Stripe only, via the connector attached to [Create checkout session](<Create checkout session/script.ts>) and [Record order](<Record order/script.ts>) — `POST /v1/checkout/sessions` and `GET /v1/checkout/sessions/{id}`. No secrets live in the code.

**Side effects.** Real charges and Stripe receipts when a customer pays; writes orders and mutates stock in the `store` volume. `/store` and `/store-data` are read-only to shoppers.

**Operational notes**

- Webhook signatures are not verified, and don't need to be: the event body is only read for the session id, and every recorded value is re-fetched from Stripe with the connector's credential. A forged POST can't create an order.
- Redeliveries are safe — an already-recorded session returns `duplicate` without touching stock.
- Stock is checked at checkout but only decremented on payment, so the last shirt can be sold twice in a race. Watch for it and refund; reserving stock at checkout would let abandoned carts strangle inventory.
- If the confirmation page keeps saying the summary is "still syncing", the webhook isn't arriving — check the endpoint in Stripe first.

**Common changes**

- Products, prices, initial stock: `CATALOGUE` in [Seed catalogue/script.ts](<Seed catalogue/script.ts>), then re-run the step.
- Shipping rates, countries, free-shipping threshold: the constants at the top of [Create checkout session/script.ts](<Create checkout session/script.ts>).
- Brand name, hero copy, ticker: [Storefront/App.tsx](<Storefront/App.tsx>); palette and fonts in [Storefront/globals.css](<Storefront/globals.css>).
- Real product photography: replace [Storefront/Motif.tsx](<Storefront/Motif.tsx>), which currently generates CSS patterns from each product's `accent` and `motif` columns.

**Not built yet:** shipped-notification emails, tax calculation (add Stripe Tax to the session once it's activated on your account), discount codes, and a returns flow.
