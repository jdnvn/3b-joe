The write API behind Mission Control: `POST /mission-control-api/commands` (space members only).

**Request requirements:**
- The platform-verified `x-3b-authenticated-email` header.
- `x-amc-request: 1` (a CSRF guard: a custom header forces a CORS preflight that this route never grants).
- `Content-Type: application/json`.
- A body of at most 64 KB.

**Commands (`type`):**
- `create`: validates the title, goal and policy against the defaults and hard limits in `policy.json`. It normalizes web domains, always keeps `team_status` and `submit_final`, removes `run_command` when execution is disabled and `web_fetch` when no domains are allowlisted, and notes when deny mode will refuse commands. It writes `task.json` (the policy and catalog snapshot), the owner index entry and a create command. Returns `201` with the task id and kicks Team Runtime.
- `pause`, `resume`, `cancel`, `recover`, `stop_agent`, `decide` (approve or deny, with an optional answer), `message`: the owner only. Each writes a command file for the task, returns `202` and kicks Team Runtime. The command is applied at the next tick.
- `halt_all`, `release_all`: write a halt record under `control/halts/` that every task checks at each tick.

This step never edits `state.json`. Only the Team Runtime chain holding the task lease does, so commands cannot race with the scheduler.
