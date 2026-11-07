The Agent Mission Control webpage at `/mission-control` (space members only). It renders straight away and talks only to Mission API (reads) and Mission Commands (writes). Every POST sends JSON with `x-amc-request: 1`.

**Pages and tabs.** All state is in the URL: `page`, `task`, `tab`, `agent`, `artifact`, `show`, `filter`.
- **Task rail:** your tasks with status, spend meter, active agents, pending approvals and a stalled flag. Filter by all, active or done.
- **New task:** goal, coding or general, budgets and caps (with hard limits shown), the tool ceiling grouped by executor, the code-execution network mode with an honest enforcement badge, the web_fetch allowlist and the delivery gates.
- **Organization:** the agent tree (persona, role, profile, budget, turns, what each agent is waiting on), activity lanes over time, the final delivery with its gate results, and spend by agent. Clicking an agent focuses every view on it; press Esc to clear.
- **Timeline:** the event history, with multi-select category filters, a denials-and-failures toggle, the agent filter, and run and execution IDs on each event.
- **Agent:** the transcript (text, reasoning, tool calls paired with their results), permissions (held tools vs ceiling, approved grants), Isolated Tool Runner jobs, the inbox and Stop agent.
- **Artifacts:** patches as per-file diffs or documents, with reviews and test evidence, and Copy and Download.
- **Approvals:** pending requests with approve/deny or an answer, the decision history, and the actions that are refused automatically.
- **Policy:** the task's policy snapshot, the permission-profile matrix and the capability matrix.
- **Capabilities:** the global matrix, the latest isolation probe, hard limits, model pricing and roles.

**Controls:** Pause/Resume, Cancel, Message, Recover (shown when stalled or recoverable), Stop agent, and Halt all/Release. Each one says it is cooperative.

**Refreshing.** One loop for the whole page: every 3 s while something is active, otherwise every 10 s. Task events are fetched incrementally by sequence number, and a transcript is fetched only when its size changes.

**Files.**
- `render.ts`: injects the branch-aware API base as `window.__AMC__`.
- `App.tsx`: the app shell.
- `lib/`: API client, URL state, polling and formatting.
- `components/`: the views.
