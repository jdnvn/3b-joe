The admin read/write API behind the [Admin](../Admin/App.tsx) page.

**Trigger:** `/store-admin-api` (`route_type = "api"`, `route_auth = "space"`) — space members only, by browser session or API key.

- `GET` returns the whole dashboard snapshot: totals, every variant's stock, and the 200 most recent orders with their line items and parsed shipping addresses.
- `POST {"action":"fulfil","sessionId","tracking"}` marks a paid order shipped. It only matches rows still in `paid` status, so a double click returns `409` rather than overwriting the shipped date.
- `POST {"action":"restock","variantId","stock"}` sets an absolute stock level.

Both actions return the refreshed snapshot, so the page never needs a second request to stay in sync.

Every mutation is logged to stderr with the caller's email, taken from the `x-3b-authenticated-email` header that the platform adds to `space` routes and that step code cannot forge.

Mounts the `store` volume as an exclusive writer so admin edits cannot interleave with an incoming order. Contract in [api.json](api.json).
