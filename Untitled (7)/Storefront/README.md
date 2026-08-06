The public shop.

**Trigger:** `GET /store` (public route, `route_type = "webpage"`).

The page renders immediately and then fetches `/store-data` ([Store data](<../Store data/script.ts>)) for the catalogue, so it is never blocked on a data step. The cart lives in `localStorage`, so it survives a reload and a bounce through Stripe.

Pressing Checkout posts the cart to `/store-checkout` ([Create checkout session](<../Create checkout session/script.ts>)) and redirects to Stripe's hosted payment page. Stripe returns the customer to this same route:

- `?status=success&session_id=…` renders [Confirmation.tsx](Confirmation.tsx), which polls `/store-data?order=…` for a few seconds until the webhook has recorded the order, then falls back to a "check your receipt" message.
- `?status=cancelled` renders a banner and leaves the cart intact.

Files: [App.tsx](App.tsx) is the shell and cart state, [ProductCard.tsx](ProductCard.tsx) a product, [Cart.tsx](Cart.tsx) the drawer, [Motif.tsx](Motif.tsx) the generated CSS artwork standing in for photography, and [store.ts](store.ts) the shared types and helpers.

Sold-out sizes are struck through and low stock shows a count, both straight from the live stock table. There are no product photographs — each product renders a generated pattern from its `accent` and `motif` columns; replace `Motif.tsx` with `<img>` tags when you have real images.
