Calls the `/calculate` endpoint on the `joe.3b.live` workflow with a fixed operand payload and prints the JSON response.

Request: `POST https://joe.3b.live/calculate` with `{"a": 6, "b": 7, "op": "multiply"}`.
Response: `{"a":6,"b":7,"op":"multiply","result":42}`.

Auth is injected by the attached connector. See [script.ts](script.ts).
