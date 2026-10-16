The back office: what has sold, what still needs packing, and what is running low.

**Trigger:** `GET /store-admin` (`route_type = "webpage"`, `route_auth = "space"`) — only members of this workflow's space can open it.

Reads and writes through `/store-admin-api` ([Admin actions](<../Admin actions/script.ts>)); the page holds no logic of its own beyond presentation. Two tabs:

- **Orders** — revenue, order count and a queue of orders awaiting shipment, newest first, each with the shipping address and line items. Entering an optional tracking number and pressing Mark shipped moves it to the shipped list.
- **Stock** — every variant with its SKU and on-hand count, editable in place. Zero-stock rows are highlighted; anything at five or fewer is counted as low in the tab label.

Marking an order shipped does **not** email the customer — that is the obvious next thing to add.
