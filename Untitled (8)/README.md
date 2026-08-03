A minimal test API: one step that accepts a JSON arithmetic request and returns the result.

`POST /calculate` with `{ "a": 6, "b": 7, "op": "multiply" }` returns `{ "a": 6, "b": 7, "op": "multiply", "result": 42 }`. The route is public — anyone on the internet can call it.

Everything happens in [Calculate/script.ts](Calculate/script.ts) — no external services, no connectors, no side effects. Add operations by extending the `ops` map there and updating [Calculate/api.json](Calculate/api.json).
