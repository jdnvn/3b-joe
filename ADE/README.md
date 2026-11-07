A personal agentic development environment: spin up Claude Code or Codex agents on cloud devboxes, watch them work, follow up, and review their changes.

[App](<App/README.md>) is the interface at `/ade`. [API](<API/README.md>) at `/ade/api` does everything else: it claims a devbox from Roomba’s warm pool (`roomba-warm-pool` in eu-west-1), starts turns with Roomba’s on-box `roomba.sh`, and reads transcripts and diffs back over SSM.

Each agent is a Roomba session: its own worktree on branch `roomba/<session>` (or an existing PR branch), pushed and opened as a draft PR by the Roomba GitHub bot. Follow-ups resume the same harness session. One devbox is claimed and reused for every agent until it’s released.

Devboxes are the runtime until 3B steps can run for hours; the runtime lives entirely in `API/devbox.ts` and `API/box.py`.

## Setup

The API step needs an AWS connector (OIDC role federation) whose role can, in account 861104818459:

- `autoscaling:DescribeAutoScalingGroups`, and `autoscaling:DetachInstances` on `roomba-warm-pool`
- `ec2:DescribeInstances`, and `ec2:CreateTags` / `ec2:TerminateInstances` on pool and `Owner=ade` instances
- `ssm:SendCommand` (`AWS-RunShellScript`) on `Owner=ade` instances, and `ssm:GetCommandInvocation`
- `bedrock:ListInferenceProfiles` (optional; the model picker falls back to known IDs)

Roomba’s `3BDevboxManager` role has this shape but trusts only Roomba’s connector on hq.3b.dev.
