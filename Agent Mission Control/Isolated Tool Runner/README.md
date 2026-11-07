Runs one agent's batch of workspace tool calls in its own execution, then returns `amc-exec-result` to Team Runtime.

**Input.** An `amc-exec` message from Team Runtime, containing the batch, one agent's gzipped workspace, any imported artifacts and the task's execution policy.

**Tools:**
- `list_files`, `read_file`, `write_file`, `replace_in_file`: paths are confined to the workspace, symlinks are checked, `.git` is blocked and `.amc-imports` is read-only.
- `run_command`:
  - Runs with a clean environment in a detached process group, with `prlimit` file-size and process limits.
  - The whole group is SIGKILLed at the timeout (default 60 s, max 120 s) and again when the command exits.
  - Output is capped, keeping the head and tail.
  - In `deny` mode it fails closed unless a network namespace can be created (on 3B it cannot).
- `export_artifact`: a patch from `git diff --cached --binary` against a deterministic empty root, or a document.
- `import_artifact`: commits current work, then runs `git apply --3way` and rolls back on failure. Git runs with hardened `-c` flags and an empty template.
- `web_fetch`: HTTPS only, allowlisted domains and their subdomains, every redirect re-checked (max 3), 200 KB cap, HTML converted to text.

**Output.** Results, the updated workspace archive (node_modules, .venv and caches excluded; 8 MB cap) and an isolation probe (network namespace, privilege drop, process-group kill).

**Boundary.** No connectors and no volumes, so agent code never sees the model credential or the mission store. Commands run as root with zero capabilities in the same execution as this script, so they could tamper with their own batch's results. Team Runtime treats results as evidence, never as authority over policy.
