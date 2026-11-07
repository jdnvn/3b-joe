The scheduler and agent runtime. Each execution is one **tick** for one task, and runs at most one model request.

**Triggers.** Mission Commands kicks it after a create or task command. Its own `amc-tick` output re-triggers it (the async self-loop). An `amc-exec-result` from Isolated Tool Runner feeds it tool results.

**Each tick:**
1. Acquire or continue the task lease. Ticks are serialized by chain id and sequence number; an expired lease can be taken over via Recover, and its unreported reservations are charged in full.
2. Apply queued owner commands: pause, resume, cancel, stop_agent, decide, message, recover. Then check the latest global halt, the deadline and the budgets.
3. Do one unit of work:
   - Run one model turn for a ready agent. The worst-case cost is reserved against the task and agent budgets first, then reconciled from reported usage.
   - Or dispatch one batch of workspace tool calls to Isolated Tool Runner (`amc-exec`, carrying that agent's workspace snapshot and imports).
   - Or record a batch's results.
4. Emit the next `amc-tick`, or nothing once the task is terminal or idle (waiting on approvals with no other work).

**Policy in code (`amc/policy.ts`, `amc/tools.ts`).** Every tool call is checked against the agent's tools: its profile ∩ its parent's tools ∩ the task ceiling, plus approved grants. Spawning is limited by the concurrency, instance and depth caps and by the remaining budget. Review rounds are bounded. `submit_final` runs the delivery gates.

**Files.**
- `agent.ts`: entry point.
- `amc/tick.ts`: the scheduler.
- `amc/tools.ts`: runtime tools.
- `amc/registry.ts`: agent instances.
- `amc/store.ts`: atomic JSON writes and the event log.
- `amc/prompts.ts`: role personas.
- `policy.json`: catalog, profiles, roles and hard limits.
- `model.json`: model settings.
- `runtime/`: the canonical agent template loop.

It has the only model connector (`anthropic-rosie`) and mounts the `amc` volume read-write.
