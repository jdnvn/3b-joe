`POST /beacon/draft` — turns an engineer's rough notes into a customer-facing status update. Contract in [api.json](api.json).

Given the notes plus the incident's title, current status, affected components, and previous updates, Claude writes two to four sentences in plain English: what customers experience, what is known, what is being done, and when the next update comes. The prompt forbids internal hostnames, employee names, ticket ids, vendor names, stack traces, blame, and recovery promises the notes don't support — and it returns a `withheld` list naming what it left out, so the operator can confirm the omission was right.

Purely read-only: it holds no volume mount and publishes nothing. The operator posts the text to [Beacon write](<../Beacon write/script.ts>) if they accept it. Notes are treated as untrusted data. Structured output via a forced tool call ([claude.ts](claude.ts)).
