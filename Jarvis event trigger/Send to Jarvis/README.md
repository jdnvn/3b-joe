Posts an event to the internal Jarvis service at `POST http://jarvis.joe.internal:7777/event`.

Input comes from stdin as a JSON object — typically the event envelope:

```json
{ "source": "sentry", "kind": "new-issue", "payload": { }, "dedupe_key": "..." }
```

The body is forwarded to Jarvis unchanged. Authentication is injected by the **Jarvis** connector (API key), so [script.ts](script.ts) sends a plain request with no credentials.

On success the step writes `{"status":200,"response":"..."}` to stdout. A non-2xx response from Jarvis, empty input, or malformed JSON fails the step so it doesn't silently swallow a dropped event.

Note: the connector's allowed-URL pattern must include the `:7777` port, or the proxy skips auth injection and Jarvis replies `401 unauthorized`.
