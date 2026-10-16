Runs every 5 minutes (when published). Fetches snapshot frames from five independent NOAA BuoyCAM ocean cameras (stations 41001, 41002, 44011 in the Atlantic; 46059, 51001 in the Pacific) in parallel with a 15 s per-camera timeout, hashes each frame, and derives the round output as:

    randomness = SHA-256("ocean-entropy-beacon-v1" | round | timestamp | prev_output | local_entropy | station:frame_hash...)

`local_entropy` is 32 bytes of system CSPRNG output, published with the round, so every round is fully recomputable and auditable from published data while remaining unpredictable before publication. Rounds are hash-chained via `prev_output` and Ed25519-signed (keypair generated on first run, stored in the `beacon` volume). Requires at least 2 reachable cameras, otherwise fails without emitting a round.

State lives in SQLite at `/storage/beacon/beacon.db` (exclusive writer).
