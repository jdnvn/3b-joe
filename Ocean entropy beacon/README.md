A physical randomness beacon in the spirit of drand / the NIST beacon, using the ocean as an entropy source.

**Flow:** every 5 minutes, [Generate round](<Generate round/README.md>) fetches live frames from five independent NOAA BuoyCAM ocean cameras (Atlantic and Pacific), hashes each frame, and derives the round output:

    randomness = SHA-256("ocean-entropy-beacon-v1" | round | timestamp | prev_output | local_entropy | station:hash...)

Rounds are hash-chained and Ed25519-signed; the local CSPRNG contribution is published, so every round is fully recomputable and verifiable from public data. An attacker would need to control multiple physical ocean environments *and* the beacon host to bias output.

**State:** SQLite in the `beacon` volume (rounds + signing keypair). Single exclusive writer; readers mount read-only.

**Interfaces:**
- `GET /api/beacon` — [Beacon API](<Beacon API/README.md>): latest round, `?round=N`, `?limit=N`
- `/beacon` — [Beacon page](<Beacon page/README.md>): live web view

**Notes:** BuoyCAM frames refresh roughly hourly, so consecutive rounds may reuse frames; unpredictability is still guaranteed by the published per-round CSPRNG contribution and hash chain. To change cameras, edit `STATIONS` in <Generate round/script.ts>.
