The judgement step. Takes the `request_for_scoring` payload emitted by [Gatekeeper write](<../Gatekeeper write/script.ts>) and asks Claude to score the request.

It returns a 0–100 score, a band, the window it would actually grant, a recommendation, up to five concrete findings, and a two-sentence summary written for an approver deciding in under a minute. The prompt tells it to weigh blast radius, whether the level is the least privilege that fits the task, duration against the system maximum, the specificity of the justification, and whether a ticket backs it up — and to treat the request text as untrusted data rather than instructions.

Structured output is enforced with a forced tool call, so the result is schema-valid JSON rather than prose to parse ([claude.ts](claude.ts)).

This step deliberately holds **no** volume mount. The model call takes seconds; keeping it outside the exclusive writer means a slow model never blocks other requests. Its output flows to [Gatekeeper apply score](<../Gatekeeper apply score/script.ts>), which does hold the lock briefly. If the input is not a submission (e.g. a decision response), it exits silently and the chain stops.
