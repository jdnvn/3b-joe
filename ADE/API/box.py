import base64
import gzip
import json
import os
import pwd
import signal
import subprocess
import sys
import time

USER = "ec2-user"
PW = pwd.getpwnam(USER)
ADE = os.path.join(PW.pw_dir, "ade")
SESSIONS = os.path.join(PW.pw_dir, "roomba-sessions")
ROOMBA = "/opt/devbox/scripts/roomba.sh"
# GetCommandInvocation returns at most 24,000 characters of stdout.
LIMIT = 23000
READ_BUDGET = 400_000


def emit(obj):
    sys.stdout.write(base64.b64encode(gzip.compress(json.dumps(obj).encode())).decode())


def encoded_size(obj):
    return len(gzip.compress(json.dumps(obj).encode())) * 4 // 3 + 4


def own(path):
    os.chown(path, PW.pw_uid, PW.pw_gid)


def ensure_dir(path):
    os.makedirs(path, exist_ok=True)
    own(path)


def session_dir(sid):
    return os.path.join(SESSIONS, f"session-{sid}")


def run_as_user(*argv):
    return subprocess.run(["sudo", "-u", USER, *argv], capture_output=True, text=True).stdout


def leader(sid):
    try:
        with open(os.path.join(ADE, f"{sid}.pid")) as f:
            return int(f.read().strip())
    except (FileNotFoundError, ValueError):
        return None


def session_members(pid):
    members = []
    for entry in os.listdir("/proc"):
        if not entry.isdigit():
            continue
        try:
            with open(f"/proc/{entry}/stat") as f:
                stat = f.read()
        except OSError:
            continue
        fields = stat[stat.rindex(")") + 2 :].split()
        if int(fields[3]) == pid:
            members.append(int(entry))
    return members


def tail(path, n):
    try:
        with open(path, "rb") as f:
            f.seek(0, os.SEEK_END)
            f.seek(max(0, f.tell() - n))
            return f.read().decode(errors="replace")
    except FileNotFoundError:
        return ""


def status(sid, rid):
    d = session_dir(sid)
    if not os.path.isdir(d):
        return {"state": "gone"}
    result = os.path.join(d, f"run-{rid}.json")
    if os.path.exists(result):
        with open(result) as f:
            run = json.load(f)
        return {"state": run["status"], "run": run}
    pid = leader(sid)
    if pid and session_members(pid):
        return {"state": "running"}
    return {"state": "dead", "log": tail(os.path.join(ADE, f"{rid}.log"), 3000)}


def shrink(value, cap):
    if isinstance(value, str):
        return value if len(value) <= cap else value[:cap] + f"\n… {len(value) - cap} more chars"
    if isinstance(value, list):
        return [shrink(v, cap) for v in value]
    if isinstance(value, dict):
        return {k: shrink(v, cap) for k, v in value.items()}
    return value


def parse(line, cap):
    text = line.decode(errors="replace").rstrip("\n")
    try:
        return shrink(json.loads(text), cap)
    except ValueError:
        return {"type": "ade_raw", "text": shrink(text, cap)}


def read_lines(path, offset):
    lines, consumed = [], 0
    try:
        f = open(path, "rb")
    except FileNotFoundError:
        return lines
    with f:
        f.seek(offset)
        while consumed < READ_BUDGET:
            line = f.readline()
            if not line.endswith(b"\n"):
                break
            lines.append((len(line), line))
            consumed += len(line)
    return lines


def poll(sid, rid, offset):
    path = os.path.join(session_dir(sid), "transcript.ndjson")
    size = os.path.getsize(path) if os.path.exists(path) else 0
    raw = read_lines(path, offset)
    out = {"size": size, "status": status(sid, rid)}
    for cap in (4000, 1000, 200):
        lines = [parse(line, cap) for _, line in raw]
        while lines:
            out["lines"] = lines
            out["next"] = offset + sum(n for n, _ in raw[: len(lines)])
            if encoded_size(out) <= LIMIT:
                return emit(out)
            lines = lines[: len(lines) * 4 // 5]
    out["lines"] = []
    out["next"] = offset
    emit(out)


def statuses(pairs):
    emit({sid: status(sid, rid) for sid, rid in pairs})


def launch(spec):
    sid, rid = spec["sid"], spec["rid"]
    ensure_dir(ADE)
    ensure_dir(SESSIONS)
    d = session_dir(sid)
    ensure_dir(d)
    transcript = os.path.join(d, "transcript.ndjson")
    marker = {"type": "ade_turn", "run_id": rid, "prompt": spec["prompt"], "ts": time.time()}
    with open(transcript, "a") as f:
        f.write(json.dumps(marker) + "\n")
    own(transcript)
    prompt_file = os.path.join(ADE, f"{rid}.prompt")
    with open(prompt_file, "w") as f:
        f.write(spec["prompt"])
    own(prompt_file)

    argv = [ROOMBA, "--harness", spec["harness"], "--repo", spec["repo"], "--model", spec["model"]]
    argv += ["--session-id", sid, "--run-id", rid]
    for flag in ("branch", "effort", "resume"):
        if spec.get(flag):
            argv += [f"--{flag}", spec[flag]]
    cmd = ["sudo", "-u", USER, "-H", "--", "bash", "-lc", 'exec "$@" --prompt "$(cat "$0")"', prompt_file, *argv]
    log = open(os.path.join(ADE, f"{rid}.log"), "wb")
    proc = subprocess.Popen(
        cmd, cwd=PW.pw_dir, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT, start_new_session=True
    )
    pid_file = os.path.join(ADE, f"{sid}.pid")
    with open(pid_file, "w") as f:
        f.write(str(proc.pid))
    own(pid_file)
    emit({"pid": proc.pid})


def stop(sid):
    pid = leader(sid)
    members = session_members(pid) if pid else []
    for member in members:
        try:
            os.kill(member, signal.SIGTERM)
        except ProcessLookupError:
            pass
    emit({"stopped": len(members)})


def diff(sid):
    wt = os.path.join(session_dir(sid), "worktree")
    if not os.path.isdir(wt):
        return emit({"error": "no worktree"})
    git = lambda *a: run_as_user("git", "-C", wt, *a)
    base = git("merge-base", "HEAD", "origin/HEAD").strip() or git("merge-base", "HEAD", "origin/main").strip()
    out = {
        "branch": git("rev-parse", "--abbrev-ref", "HEAD").strip(),
        "base": base,
        "log": git("log", "--oneline", f"{base}..HEAD"),
        "stat": git("diff", "--stat", base),
        "untracked": git("ls-files", "--others", "--exclude-standard"),
    }
    patch = git("diff", base)
    lo, hi = 0, len(patch)
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if encoded_size({**out, "patch": patch[:mid]}) <= LIMIT:
            lo = mid
        else:
            hi = mid - 1
    out["patch"] = patch[:lo]
    out["truncated"] = lo < len(patch)
    emit(out)


if __name__ == "__main__":
    args = json.loads(base64.b64decode(sys.argv[1]))
    op = args.pop("op")
    if op == "poll":
        poll(args["sid"], args["rid"], args["offset"])
    elif op == "statuses":
        statuses(args["pairs"])
    elif op == "launch":
        launch(args)
    elif op == "stop":
        stop(args["sid"])
    elif op == "diff":
        diff(args["sid"])
