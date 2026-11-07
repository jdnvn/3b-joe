One place to brief, watch and restrict small teams of AI agents working on coding or general tasks. A coordinator agent reads your goal and builds a team for that task (coders, reviewers, testers, researchers, writers, sub-team leads). The agents delegate, hand work to each other as explicit artifacts, review each other, and deliver through gates that are checked in code. You can do everything from the **Agent Mission Control** page: launch tasks, see the org tree, timeline, transcripts, tool activity, artifacts, costs and approvals, and use the lifecycle controls.

#### How it fits together

```
Mission Control (webpage) ──GET──▶ Mission API (read-only views of the amc volume)
        │
        └──POST──▶ Mission Commands ──kick──▶ Team Runtime (AI Agent) ◀─┐
                   (validate, write           │  one model request per   │ self-loop
                    task / command files)     │  execution, per agent    │
                                              ├──────────────────────────┘
                                              └──amc-exec──▶ Isolated Tool Runner
                                                 ◀──results── (one agent's workspace,
                                                               no connectors, no volumes)
```

- **Agent definitions vs instances.** Roles and permission profiles live in `policy.json`. Instances are records in a task's `state.json`, so spawning an agent never creates a step or workflow. Roles that share a profile share one implementation and differ only in persona.
- **Scheduler.** Each Team Runtime execution is one tick. It holds the task lease, applies queued commands, checks halts, deadlines and budgets, then runs one model turn for a ready agent or dispatches one tool batch. It finishes by emitting the next tick to itself. Ticks are serialized per task by a lease with sequence numbers. A Recover command takes over a chain whose lease has expired.
- **Permission boundary.** Only Team Runtime has the model connector and the `amc` volume. Commands run by agents execute in Isolated Tool Runner, which gets one agent's workspace snapshot per execution and has no connectors or volumes.

#### Using it

1. Open [Agent Mission Control](https://joe.3b.live/mission-control) (space members only) and choose **New task**.
2. Write the goal and acceptance criteria. Pick coding or general, set the limits, choose the tool ceiling and the code-execution network mode, and add any web_fetch domains.
3. Watch the task in the **Organization**, **Timeline** and **Agent** tabs. Answer requests in **Approvals**. The delivered patch or document is in **Artifacts**; apply a patch locally with `git apply --3way`.
4. Controls: Pause and Resume, Cancel, Stop agent, Message the coordinator (this also reopens a completed task for a follow-up while deadline and budget allow), Recover a stalled task, and Halt all / Release for every task in the space.

Every view lives in the URL, so you can share it by copying the address.

#### Policy enforced in code

- The task policy is snapshotted into `task.json` when the task is created. Only Mission Commands writes that file, and it validates against the hard limits in `policy.json`.
- Every tool call is checked against the agent's tools. An agent's tools are its role's profile ∩ its parent's tools ∩ the task's tool ceiling, plus any grants you approve, which must also be inside the ceiling.
- Before each model request, the runtime reserves the worst-case cost (full output cap, uncached input) against both the task budget and the agent's budget.
- Concurrency, instance count, delegation depth, turns per agent, review rounds and the deadline are all enforced in code.
- Delivery gates: a coding patch needs an approving review from a different agent, plus passing command evidence from that reviewer's own workspace. If the coordinator delivers anyway, the task is marked *completed_unverified*.

Defaults: $5 per task, $2 per agent, 3 concurrent agents, 6 instances, depth 2, 2 review rounds, 20-minute deadline.

#### Honest limits

The Capabilities page in the app shows these limits live. In short:

- **Pause, cancel, stop and halt are cooperative.** They apply at the next tick and before each tool batch. 3B has no API to kill a running execution, so an in-flight model request or command finishes first; command processes are SIGKILLed at their own timeout. Cancelling cannot undo external side effects.
- **No per-agent network deny.** 3B steps cannot create network namespaces or per-execution egress rules; tenant network rules are tenant-wide. Tasks set to "Execution without network" refuse every `run_command` (fail closed). With "Open", code an agent runs can reach the internet and can bypass the web_fetch allowlist.
- **Tool-runner results can be forged by the agent's own code.** The runner script and the agent's commands share one execution, so command output is treated as evidence about that agent's work, never as authority over policy.
- **No push, merge or deploy.** No repository or deployment connector is configured, so those requests are refused automatically. Deliverables are artifacts you apply yourself.
- **No token streaming.** Background agents publish after each completed turn, and the page refreshes every few seconds.
- **Storage.** In Live, the `amc` volume belongs to the space, so other workflows in this space that mount `amc` could read it. Tasks are scoped to their owner in the API and commands, but space members are trusted at the storage level. Draft branches have their own isolated copy of `amc`.

#### Storage layout (`amc` volume)

```
tasks/<taskId>/task.json            spec + policy + catalog snapshot (Mission Commands)
tasks/<taskId>/state.json           registry, budgets, approvals, artifacts index (Team Runtime)
tasks/<taskId>/events.ndjson        append-only event history
tasks/<taskId>/commands/*.json      queued owner commands
tasks/<taskId>/agents/<id>.jsonl    per-agent transcript
tasks/<taskId>/workspaces/<id>.tgz  per-agent workspace snapshot
tasks/<taskId>/artifacts/<id>.txt   patch / document handoffs
owners/<hash>/<taskId>.json         owner index
control/halts/*.json                global halt / release records
```
