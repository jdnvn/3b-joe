The ADE interface at `GET /ade` (space members only). A client-side React app over [the API](<../API/README.md>).

- Sidebar: agents grouped by repo with live state (pulsing green while working, red on failure, hollow when the devbox is gone), and the claimed devbox with a release control.
- Agent view: the transcript (prompts, assistant text, collapsible tool calls with results), a follow-up composer, stop or archive, branch and PR links, and a Changes tab showing the worktree’s diff against its merge base.
- New agent: repo, optional existing branch, harness, model, effort, and prompt; ⌘↵ starts it. The last choices are remembered in local storage.

Keys: `c` new agent, `j`/`k` move between agents, Enter sends, Shift+Enter adds a line. The selected agent is in the URL as `?s=<session>`.

The transcript polls every 2s while the agent works and the sidebar every 5s.
