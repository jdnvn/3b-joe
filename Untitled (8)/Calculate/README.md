Simple JSON calculation endpoint for testing.

Triggered by `POST /calculate` (no authentication — publicly reachable). The request body must be JSON:

```json
{ "a": 6, "b": 7, "op": "multiply" }
```

`op` is one of `add`, `subtract`, `multiply`, `divide`. The response echoes the inputs plus a `result` field. Invalid input returns 400 with an `error` message; non-POST requests return 405.

Logic lives in [script.ts](script.ts); the contract is documented in [api.json](api.json).
