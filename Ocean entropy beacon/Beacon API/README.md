Public JSON API over the beacon's SQLite state (read-only mount of the `beacon` volume).

- `GET /api/beacon` — latest round
- `GET /api/beacon?round=N` — specific round
- `GET /api/beacon?limit=N` — most recent N rounds (max 100)

Every response includes the Ed25519 `publicKey` and per-round `signedMessage`, so anyone can recompute `randomness` (SHA-256 of the canonical message) and verify the signature.
