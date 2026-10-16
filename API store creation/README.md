A working drop-shipping t-shirt business — public storefront, real Stripe payments, and every paid order pushed automatically to **Printful**, which prints the shirt and posts it straight to the customer. Nothing is stocked, packed or shipped by you. Branded as **Monospace Supply Co.** with eleven developer-humour designs you can change by editing two files.

**Entry points**

| Route | Who can reach it | What it is |
|---|---|---|
| `GET /store` | public | The shop — [Storefront](<Storefront/App.tsx>) |
| `GET /store-data` | public | Catalogue and order lookup — [Store data](<Store data/script.ts>) |
| `POST /store-checkout` | public | Cart to Stripe session — [Create checkout session](<Create checkout session/script.ts>) |
| `GET /store-print-file` | public | Artwork, fetched by Printful — [Print file](<Print file/script.ts>) |
| `POST /store-stripe-events` | `external_id` | Stripe webhook — [Record order](<Record order/script.ts>) |
| `GET /store-admin` | space members | Back office — [Admin](<Admin/App.tsx>) |
| `/store-admin-api` | space members | Admin read/write — [Admin actions](<Admin actions/script.ts>) |

**The flow.** The storefront loads the catalogue from `/store-data`, keeps a cart in `localStorage`, and posts it to `/store-checkout`. That step re-reads every price from the database — the browser's numbers are never trusted — and opens a Stripe Checkout session that collects a shipping address and offers standard or express delivery, free standard above $75. Stripe takes the payment and returns the customer to `/store?status=success`, where the confirmation view polls for the order summary. Meanwhile Stripe delivers `checkout.session.completed` to `/store-stripe-events`; [Record order](<Record order/script.ts>) re-reads the session from the Stripe API and writes the order, then [Submit to Printful](<Submit to Printful/script.ts>) maps each line to a Printful catalogue variant, attaches the design's print file and creates the order **confirmed for production**. From `/store-admin` you watch what reached the printer and retry anything that didn't.

**Data.** One SQLite database at `/storage/store/store.db` on the `store` volume — `products`, `variants` (each mapped to a Printful catalogue variant id), `orders` and `order_items`. Print-ready artwork lives separately on the `printfiles` volume. Readers mount both `:ro`; writers mount `store` `concurrency=exclusive` so concurrent orders and admin edits cannot interleave. Draft branches get their own isolated copies, so testing here never touches live data — and a freshly published branch starts empty.

**Setup, in order**

1. **Publish the workflow.** Printful downloads artwork from `/store-print-file`, and draft-branch routes answer `401`, so nothing can print until that route is live.
2. Run [Design files](<Design files/script.py>) manually to render the artwork. It links onward to [Seed catalogue](<Seed catalogue/script.ts>), which creates the schema and loads the products. A freshly published branch starts with empty volumes, so this has to be run on the published version too.
3. In the Stripe dashboard, add a webhook endpoint pointing at this workflow's `/store-stripe-events` URL (copy it from the Links page — it includes the `external_id`) and subscribe it to `checkout.session.completed`. **Without this, payments succeed, no order is recorded and nothing is printed.**
4. In Printful, keep the store an **API-enabled store** — "Quick stores" are blocked from the API and return `403` — and give the account a billing method. `STORE_ID` in [Submit to Printful/script.ts](<Submit to Printful/script.ts>) must match that store's numeric id. Orders arrive **already confirmed**, so they go into production and get charged without further approval.
5. Check the Stripe connector holds a **test** key while you experiment, and swap it for a live key when you mean it. The Printful connector has no test mode — see the operational notes.

**External services.** Stripe (`POST /v1/checkout/sessions`, `GET /v1/checkout/sessions/{id}`) on [Create checkout session](<Create checkout session/script.ts>) and [Record order](<Record order/script.ts>); Printful v2 (`POST /v2/orders`, then `POST /v2/orders/{id}/confirmation`) on [Submit to Printful](<Submit to Printful/script.ts>). Both through connectors — no secrets in the code.

**Side effects.** Real charges and Stripe receipts when a customer pays, and a **real garment printed and shipped at your expense** for every paid order. `/store`, `/store-data` and `/store-print-file` are read-only.

**Operational notes**

- Stripe webhook signatures are not verified, and don't need to be: the event body is only read for the session id, and every recorded value is re-fetched from Stripe with the connector's credential. A forged POST can't create an order.
- Redeliveries are safe — an already-recorded session returns `duplicate`, and an order already carrying a `printful_order_id` is never submitted twice.
- **Printful accepts an order and silently drops artwork it cannot download**, which would print a blank shirt at full cost. [Submit to Printful](<Submit to Printful/script.ts>) reads every draft back, deletes it and fails rather than confirming a blank order. If you see that error, check `/store-print-file` is published and reachable.
- **Printful has no sandbox.** Set [Submit to Printful](<Submit to Printful/script.ts>)'s `CONFIRM` to `false` while experimenting so orders wait as drafts you can delete.
- If an order fails to reach Printful the step exits non-zero, so the run shows red and the order appears under *Needs attention* in the admin page with the error. A paid order that was never printed is the one failure that must never be silent.
- `/store-print-file` is public because Printful downloads artwork anonymously from its own servers. It exposes designs only.
- If the confirmation page keeps saying the summary is "still syncing", the webhook isn't arriving — check the endpoint in Stripe first.

**Common changes**

- Design wording and colours: `DESIGNS` in [Design files/designs.py](<Design files/designs.py>), then re-run that step (it re-seeds the catalogue automatically).
- Product names, copy, prices, garment and sizes: `CATALOGUE` and `SIZES` in [Seed catalogue/script.ts](<Seed catalogue/script.ts>). `SIZES` holds the Printful catalogue variant ids — to sell a different garment or colour, look up its variant ids in the Printful catalogue API and replace them.
- Shipping rates, countries, free-shipping threshold: the constants at the top of [Create checkout session/script.ts](<Create checkout session/script.ts>). These are what you charge; Printful's shipping fee comes out of your margin.
- Draft orders instead of straight to production: `CONFIRM` in [Submit to Printful/script.ts](<Submit to Printful/script.ts>).
- Brand name, hero copy, ticker: [Storefront/App.tsx](<Storefront/App.tsx>); palette and fonts in [Storefront/globals.css](<Storefront/globals.css>).
- Real mockup photography: replace [Storefront/Shirt.tsx](<Storefront/Shirt.tsx>), which currently draws an SVG tee with the real print file on the chest.

**Not built yet:** shipment tracking synced back from Printful and shipped-notification emails, tax calculation (add Stripe Tax to the session once it's activated on your account), discount codes, and a returns flow.
