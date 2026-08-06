Turns a cart into a [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) session.

**Trigger:** `POST /store-checkout` (public route, `route_type = "api"`), called by the [Storefront](../Storefront/App.tsx) cart.

**Input:** `{ "items": [{ "variantId", "quantity" }] }` — up to 20 lines, 1–10 of each.

What it does, in order:

1. Validates the shape of the cart and collapses duplicate lines.
2. Reads prices and stock from the `store` volume (read-only) — **the browser never supplies a price**, so a tampered cart cannot change what is charged.
3. Rejects the cart with `409` and a per-line reason if anything is short of stock, so the shopper sees "Only 2 left" instead of a Stripe error.
4. Creates the session with inline `price_data`, a shipping-address requirement for the countries in `SHIPPING_COUNTRIES`, and two shipping options — standard becomes free above `FREE_SHIPPING_THRESHOLD` ($75).
5. Stores the cart as compact JSON in `metadata[cart]`, which is how [Record order](<../Record order/script.ts>) knows which variants to decrement.

**Output:** `{ url, id, subtotal }`; the browser is redirected to `url`. See [api.json](api.json).

Stock is checked here but only decremented once payment succeeds, so two people can both reach Stripe for the last shirt. With single-digit stock counts that is the right trade — reserving inventory at checkout means abandoned carts lock up stock. Shipping rates, countries and the free-shipping threshold are the constants at the top of [script.ts](script.ts).

Authentication comes from the Stripe connector; test versus live mode depends on which key it holds.
