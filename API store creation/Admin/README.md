The back office: what has sold, what reached the printer, and what is on sale.

**Trigger:** `GET /store-admin` (`route_type = "webpage"`, `route_auth = "space"`) — only members of this workflow's space can open it.

Reads and writes through `/store-admin-api` ([Admin actions](<../Admin actions/script.ts>)); the page holds no logic of its own beyond presentation. Two tabs:

- **Orders** — revenue, order count, how many orders are with Printful and how many are not. Orders that failed to reach Printful are listed first under *Needs attention* with the error and a **Send to Printful again** button; the rest link out to the Printful dashboard. An optional tracking number and Mark shipped is still there as a manual override for orders you handle yourself.
- **Catalogue** — every size with its SKU, Printful variant id and price, and a switch to take it off sale. There is no stock to edit: shirts are printed when they are ordered.

Resubmitting runs [Submit to Printful](<../Submit to Printful/script.ts>) as a linked step, so its result lands a moment after the click — the page reloads itself after a few seconds to pick it up.

Marking an order shipped does **not** email the customer, and Printful's shipment status is only what it returned at submission time; live tracking lives in the Printful dashboard.
