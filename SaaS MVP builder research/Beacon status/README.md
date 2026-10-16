The public-facing status page, served at `/status`.

Shows the overall headline, 90-day uptime, incident count and mean time to resolve, any active incidents with their full update timeline, per-component health with a 90-day uptime strip (hover a bar for that day's uptime and latency), and the resolved incident history with expandable timelines.

Reads [`/beacon/data`](<../Beacon read/script.ts>) on a single 30-second loop. It writes nothing.

**Access:** like every route here it defaults to space members only. A real status page is usually wider — set `route_auth = "public"` in [config.toml](config.toml) for an open page, or `"sso"` to gate it to a customer's identity provider. That change is deliberate and left to you.
