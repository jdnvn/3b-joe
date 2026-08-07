Turns a cart into a [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) session.

**Trigger:** `POST /store-checkout` (public route, `route_type = "api"`), called by the [Storefront](../Storefront/App.tsx) cart.

**Input:** `{ "items": [{ "variantId", "quantity" }] }` — up to 20 lines, 1–10 of each.

What it does, in order:

1. Validates the shape of the cart and collapses duplicate lines.
2. Reads prices from the `store` volume (read-only) — **the browser never supplies a price**, so a tampered cart cannot change what is charged. Each size has its own price, since 2XL costs more to print.
3. Rejects a line with `409` and a reason if it is no longer sold, has been switched off in the [Admin](../Admin/App.tsx) page, or has no Printful variant to print. There is no stock check: every shirt is printed to order.
4. Creates the session with inline `price_data`, a shipping-address requirement for the countries in `SHIPPING_COUNTRIES`, and two shipping options — standard becomes free above `FREE_SHIPPING_THRESHOLD` ($75).
5. Stores the cart as compact JSON in `metadata[cart]`, which is how [Record order](<../Record order/script.ts>) knows which variants were bought and therefore which Printful variants to print.

**Output:** `{ url, id, subtotal }`; the browser is redirected to `url`. See [api.json](api.json).

Shipping rates, countries and the free-shipping threshold are the constants at the top of [script.ts](script.ts). They are flat rates you charge the customer — Printful's own shipping fee comes out of the margin, so check the two still make sense if you change the destinations you sell to.

Authentication comes from the Stripe connector; test versus live mode depends on which key it holds.
