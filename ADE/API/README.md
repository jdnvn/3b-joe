The ADE backend at `/ade/api` (space members only), called by [App](<../App/README.md>). `GET` lists agents; `POST` takes `{ "op": … }`:

| op | does |
| --- | --- |
| `create` | claims a devbox if none is running, starts a session’s first turn |
| `send` | starts a follow-up turn, resuming the harness session; `409` while working |
| `poll` | returns transcript lines from a byte offset plus the turn’s state |
| `stop` | kills the running turn |
| `diff` | worktree diff against the merge base with `origin/HEAD` |
| `rename`, `archive` | edit the session record |
| `models` | Bedrock inference profiles for the model picker |
| `release` | terminates the devbox |

Sessions are recorded in the `ade` volume (`sessions/<id>.json`, plus `box.json` for the claimed instance); transcripts and worktrees live on the devbox under `~/roomba-sessions`.

Every devbox operation sends `box.py` over SSM `AWS-RunShellScript` and runs it as root. Its output is gzipped, base64-encoded JSON kept under the 24,000 characters `GetCommandInvocation` returns, so long strings in transcript lines are cut and large transcripts arrive over several polls. Turns run detached as `ec2-user` in their own session, so `stop` signals every process in it.
