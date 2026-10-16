The grader — the piece that makes the whole system one optimization loop. Route: `POST /solidroad/api/score` (space members only).

Request body:

```json
{
  "scenarioId": "webhook-loop",
  "participant": { "type": "human", "name": "joe@…" },
  "transcript": [{ "role": "customer", "text": "…" }, { "role": "rep", "text": "…" }]
}
```

It loads the scenario's rubric, hidden context, and ideal resolution from the `solidroad` volume, has Claude score the transcript against each rubric criterion (0–100, with verbatim evidence quotes and a coaching note per criterion), computes the weighted overall in code, stores the run in the `runs` table, and returns the full scorecard with the new `runId`.

The same rubric and the same grader score humans and AI reps — `participant.type` is just a column — which is what makes the [benchmark view](../Console/App.tsx) an apples-to-apples comparison.

Writes to the `solidroad` volume (`concurrency=exclusive`, shared with [Seed library](<../Seed library/script.ts>)).
