Serves a static HTML page over HTTP.

**Trigger:** GET `/page?external_id=<id>` — access requires the unguessable `external_id` the server mints on first save.

The response is a full RFC 7230 HTTP response with an HTML body, emitted by [script.sh](script.sh).
