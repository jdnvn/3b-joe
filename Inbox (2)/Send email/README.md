Sends an outbound email through an SMTP connector.

`POST /send-email` with a JSON body:

```json
{
  "to": "alice@example.com",
  "subject": "Hello",
  "text": "Plain text body",
  "html": "<p>Optional HTML body</p>",
  "from": "me@example.com",
  "cc": "bob@example.com",
  "bcc": "carol@example.com",
  "replyTo": "me@example.com"
}
```

`to`, `subject`, and at least one of `text`/`html` are required. `to`, `cc`, and
`bcc` each accept a string or an array of strings. Responds `200` with
`{ "ok": true, "messageId": "..." }`, or `400`/`502` with `{ "error": "..." }`.

Delivery goes through the SMTP connector attached to this step — credentials and
host are injected by the proxy at runtime as `SMTP_*` environment variables. See
[script.ts](script.ts).
