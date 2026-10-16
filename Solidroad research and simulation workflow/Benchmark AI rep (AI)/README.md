The future-of-the-product piece: runs an **AI support rep** through a scenario against the same simulated customer, and returns the transcript so it can be scored by [the same grader](<../Score run (AI)/script.ts>) that scores humans.

Route: `POST /solidroad/api/benchmark` (space members only). Body: `{ "scenarioId": "webhook-loop", "maxRepTurns": 8 }` (turns optional, capped at 10).

Both sides run in this one step: the customer side reuses the exact simulation brief from [the customer sim](<../Customer sim (AI Agent)/scenario.ts>); the rep side is a support-agent prompt grounded in a small Tines knowledge base ([kb.ts](kb.ts)). The step alternates model calls until the customer closes the conversation (it appends `[CONVERSATION_CLOSED]`, which is stripped) or the turn cap is hit, then responds with `{ transcript, closed, scenarioId }`.

The console then POSTs that transcript to `/solidroad/api/score` with `participant.type = "ai"`, which is what puts humans and the AI rep on the same scorecard in the benchmark view. Reads the `solidroad` volume read-only; the scorer is the writer.
