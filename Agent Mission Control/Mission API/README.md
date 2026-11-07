The read API behind Mission Control: `GET /mission-control-api/state` (space members only). It mounts `amc` read-only, so it cannot change state. Every task view checks that the caller (`x-3b-authenticated-email`) owns the task.

**Views (`view=`):**
- `overview`: the caller's tasks, each with status, budget, agent counts, pending approvals and liveness (stalled or recoverable). Also the latest global halt, the catalog, the capability matrix and the latest isolation probe.
- `task&taskId=…&since=N`: the task spec, current state (agents, jobs, approvals, artifacts, reviews, finals), events after sequence `N`, pending commands, transcript sizes and liveness. The page polls this incrementally.
- `transcript&taskId=…&agentId=…`: the tail of one agent's transcript records.
- `artifact&taskId=…&artifactId=…`: an artifact's metadata and content.

The capability matrix labels each control as enforced, cooperative, limited, observed or unavailable, and describes the mechanism behind it. The UI shows it unchanged.
