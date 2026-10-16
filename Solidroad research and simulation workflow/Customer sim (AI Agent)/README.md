The simulated customer. Route: `POST /solidroad/api/customer` (space members only), streaming NDJSON `AgentEvent` lines back to [the console](../Console/App.tsx).

Request body:

```json
{ "scenarioId": "webhook-loop", "conversationId": "…", "message": "…", "start": true }
```

`start: true` opens a new conversation and the agent replies with the customer's opening message; every later request sends only the rep's new message plus the `conversationId`, since the transcript is held server-side.

`buildInput` in [agent.ts](agent.ts) reads the scenario from the `solidroad` volume (read-only) and injects it as a `<simulation_brief>` in the conversation's first message — that is how one static [system.md](system.md) plays six different customers. The brief includes the scenario's `hiddenContext`, which the customer reveals only when the rep asks the right question, so the brief must never be echoed to the client.

Transcripts persist per authenticated user in the `conversations` volume. Thinking is disabled and `maxOutputTokens` is small on purpose — a role-played customer needs to answer at conversational speed.
