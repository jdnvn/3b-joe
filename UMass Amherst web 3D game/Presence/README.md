Presence exchange behind the multiplayer game, served at `/zoomass-presence` (space-authenticated API).

Each client POSTs JSON `{ id, name, campus, x, y, z, yaw, leaving? }` roughly four times a second; the response is `{ now, you, players }`, where `players` lists up to 32 other clients in the same `campus` channel seen within the last 6 seconds (positions are feet-on-ground, in the caller's world units). `campus` is a channel key of `<campus slug>:<tiles|osm>` so clients in different render modes — whose coordinate systems differ — never mix.

State lives in `presence.sqlite` on the `zoomass_presence` volume, mounted with exclusive concurrency because every request updates the same table. Rows older than 60 seconds are pruned on each request, and `leaving: true` (sent on `pagehide`) removes the caller immediately.
