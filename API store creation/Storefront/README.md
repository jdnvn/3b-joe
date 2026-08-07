The public shop.

**Trigger:** `GET /store` (public route, `route_type = "webpage"`).

The page renders immediately and then fetches `/store-data` ([Store data](<../Store data/script.ts>)) for the catalogue, so it is never blocked on a data step. The cart lives in `localStorage`, so it survives a reload and a bounce through Stripe.

Pressing Checkout posts the cart to `/store-checkout` ([Create checkout session](<../Create checkout session/script.ts>)) and redirects to Stripe's hosted payment page. Stripe returns the customer to this same route:

- `?status=success&session_id=…` renders [Confirmation.tsx](Confirmation.tsx), which polls `/store-data?order=…` for a few seconds until the webhook has recorded the order, then falls back to a "check your receipt" message.
- `?status=cancelled` renders a banner and leaves the cart intact.

Files: [App.tsx](App.tsx) is the shell and cart state, [ProductCard.tsx](ProductCard.tsx) a product, [Cart.tsx](Cart.tsx) the drawer, [Shirt.tsx](Shirt.tsx) the product image, and [store.ts](store.ts) the shared types and helpers.

There are no product photographs. [Shirt.tsx](Shirt.tsx) draws a black tee silhouette in SVG and places the design's **actual print file** on the chest, loaded from `/store-print-file` ([Print file](<../Print file/script.ts>)) — the same image Printful prints, so the preview cannot drift from the product. Swap in real mockup photography by replacing that one component.

Prices are per size, because 2XL costs more to print. Nothing is ever sold out: sizes only disappear when switched off from the [Admin](../Admin/App.tsx) page, in which case they are struck through.
