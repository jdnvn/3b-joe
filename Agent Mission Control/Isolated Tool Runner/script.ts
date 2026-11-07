// Isolated Tool Runner. One execution runs one agent's tool batch against that
// agent's workspace snapshot and reports back to the Team Runtime.
//
// What this step is, honestly:
//   - It holds no connectors and mounts no volumes, so code running here cannot
//     reach the model key, the mission store or another agent's workspace. The
//     only workspace it ever sees is the one in its input.
//   - It is NOT a hard sandbox against the code it runs: commands run as the same
//     (root, zero-capability) user as this script, with the platform's default
//     outbound network. A command could tamper with this execution's own output.
//     The runtime therefore treats results as untrusted data about this one
//     agent's batch, never as authority.
//   - Commands run in a fresh process group with a clean environment and are
//     SIGKILLed (whole group) at their timeout.
import { spawn, spawnSync } from "node:child_process";
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";

type Call = { toolCallId: string; tool: string; input: Record<string, unknown> };
type ExecInput = {
  type: "amc-exec";
  taskId: string;
  chainId: string;
  seq: number;
  batchId: string;
  agentId: string;
  calls: Call[];
  workspace: string | null;
  imports: Record<string, { kind: string; content: string }>;
  policy: { execNetwork: "open" | "disabled" | "deny"; webDomains: string[]; defaultTimeoutSec: number; maxTimeoutSec: number };
};
type Result = { toolCallId: string; ok: boolean; output: Record<string, unknown>; exitCode?: number; durationMs?: number };

const STARTED = Date.now();
const BATCH_BUDGET_MS = 270_000;
const WORKSPACE_CAP = 8 * 1024 * 1024;
const PATCH_CAP = 2 * 1024 * 1024;
const DOC_CAP = 400 * 1024;
const FETCH_CAP = 200 * 1024;
const STREAM_KEEP = 2 * 1024 * 1024;
const OUT_HEAD = 10_000;
const OUT_TAIL = 10_000;
const EXCLUDED_DIRS = ["node_modules", ".venv", "__pycache__", ".cache"];
const FIXED_DATE = "2000-01-01T00:00:00Z";

// ---------- input ----------

function parse(raw: string): ExecInput | null {
  const text = raw.trim();
  if (!text.startsWith("{")) return null;
  try {
    const v = JSON.parse(text);
    if (v && v.type === "amc-exec" && Array.isArray(v.calls) && typeof v.batchId === "string") return v as ExecInput;
  } catch {}
  return null;
}

const input = parse(await Bun.stdin.text());
// Every Team Runtime output fans out here; only exec batches are for us.
if (!input) process.exit(0);

// ---------- helpers ----------

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…[${s.length - n} more chars]` : s);
function headTail(s: string): { text: string; truncated: boolean } {
  if (s.length <= OUT_HEAD + OUT_TAIL) return { text: s, truncated: false };
  return { text: `${s.slice(0, OUT_HEAD)}\n…[${s.length - OUT_HEAD - OUT_TAIL} chars omitted]…\n${s.slice(-OUT_TAIL)}`, truncated: true };
}
const remainingMs = () => BATCH_BUDGET_MS - (Date.now() - STARTED);

const base = await mkdtemp("/tmp/amc-");
const ws = join(base, "ws");
const home = join(base, "home");
const tmp = join(base, "tmp");
await mkdir(ws, { recursive: true });
await mkdir(home, { recursive: true });
await mkdir(tmp, { recursive: true });

const gitEnv = {
  PATH: "/usr/local/bin:/usr/bin:/bin",
  HOME: home,
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_AUTHOR_NAME: "amc",
  GIT_AUTHOR_EMAIL: "amc@localhost",
  GIT_COMMITTER_NAME: "amc",
  GIT_COMMITTER_EMAIL: "amc@localhost",
  GIT_AUTHOR_DATE: FIXED_DATE,
  GIT_COMMITTER_DATE: FIXED_DATE,
  GIT_TERMINAL_PROMPT: "0",
};
// Command-line config overrides anything a command may have written into
// .git/config: no hooks, no fsmonitor, no pager or external diff, no filters.
const GIT_FLAGS = [
  "-c", "core.hooksPath=/dev/null",
  "-c", "core.fsmonitor=false",
  "-c", "core.pager=cat",
  "-c", "commit.gpgsign=false",
  "-c", "init.defaultBranch=main",
  "-c", "safe.directory=*",
  "-c", "core.attributesFile=/dev/null",
];

function git(args: string[], opts: { input?: string } = {}) {
  const r = spawnSync("git", [...GIT_FLAGS, ...args], { cwd: ws, env: gitEnv, input: opts.input, maxBuffer: 64 * 1024 * 1024, encoding: "utf8" });
  return { code: r.status ?? -1, out: r.stdout ?? "", err: r.stderr ?? (r.error ? String(r.error) : "") };
}
function gitOk(args: string[]) {
  const r = git(args);
  if (r.code !== 0) throw new Error(`git ${args[0]} failed: ${clip(r.err || r.out, 1500)}`);
  return r.out;
}

async function ensureRepo() {
  const has = await stat(join(ws, ".git")).then(() => true, () => false);
  if (!has) {
    gitOk(["init", "-q", "--template="]);
    // Every workspace shares the same deterministic empty root commit, so a patch
    // exported from one workspace applies cleanly to any other.
    gitOk(["commit", "-q", "--allow-empty", "-m", "amc: empty root"]);
  }
  await mkdir(join(ws, ".git", "info"), { recursive: true });
  await writeFile(join(ws, ".git", "info", "exclude"), [...EXCLUDED_DIRS.map((d) => `${d}/`), ".amc-imports/", ""].join("\n"));
  // Attribute-driven filters could run arbitrary programs during git add/diff.
  await rm(join(ws, ".git", "info", "attributes"), { force: true });
}

function rootCommit(): string {
  return gitOk(["rev-list", "--max-parents=0", "HEAD"]).trim().split("\n").at(-1)!;
}

async function restoreWorkspace(b64: string | null) {
  if (b64) {
    const tgz = join(base, "in.tgz");
    await writeFile(tgz, Buffer.from(b64, "base64"));
    const r = spawnSync("tar", ["-xzf", tgz, "-C", ws, "--no-same-owner", "--no-same-permissions"], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`workspace restore failed: ${clip(r.stderr ?? "", 800)}`);
    await rm(tgz, { force: true });
  }
  await ensureRepo();
}

async function archiveWorkspace(): Promise<{ b64: string | null; warning?: string }> {
  const out = join(base, "out.tgz");
  const args = ["-czf", out, ...EXCLUDED_DIRS.map((d) => `--exclude=${d}`), "-C", ws, "."];
  const r = spawnSync("tar", args, { encoding: "utf8" });
  if (r.status !== 0) return { b64: null, warning: `workspace could not be archived: ${clip(r.stderr ?? "", 400)}; changes from this batch were not saved` };
  const buf = await readFile(out);
  if (buf.length > WORKSPACE_CAP)
    return { b64: null, warning: `workspace archive is ${(buf.length / 1048576).toFixed(1)} MB, over the ${WORKSPACE_CAP / 1048576} MB cap; changes from this batch were not saved. Delete large generated files.` };
  return { b64: buf.toString("base64") };
}

// ---------- path confinement ----------

let wsReal = "";
async function confined(p: unknown, { forWrite = false } = {}): Promise<string> {
  if (typeof p !== "string" || !p.trim()) throw new Error("path is required");
  if (p.includes("\0")) throw new Error("invalid path");
  const abs = resolve(ws, p.replace(/^\/+/, ""));
  const rel = relative(ws, abs);
  if (rel.startsWith("..") || resolve(ws, rel) !== abs) throw new Error("path escapes the workspace");
  const parts = rel.split(sep);
  if (parts.includes(".git")) throw new Error("the .git directory is managed by the runtime");
  if (parts[0] === ".amc-imports" && forWrite) throw new Error(".amc-imports is read-only");
  // Walk every existing component: no symlink may lead out of the workspace.
  let cur = ws;
  for (const part of parts.filter(Boolean)) {
    cur = join(cur, part);
    const st = await lstat(cur).catch(() => null);
    if (!st) break;
    if (st.isSymbolicLink()) {
      const target = await realpath(cur).catch(() => null);
      if (!target || !(target === wsReal || target.startsWith(wsReal + sep))) throw new Error("path resolves through a symlink outside the workspace");
      if (forWrite && cur === abs) throw new Error("refusing to write through a symlink");
    }
  }
  return abs;
}

// ---------- tools ----------

async function listFiles(i: Record<string, unknown>) {
  const root = i.path ? await confined(i.path) : ws;
  const entries: { path: string; bytes: number; type: string }[] = [];
  let truncated = false;
  async function walk(dir: string) {
    if (entries.length >= 500) return void (truncated = true);
    const names = (await readdir(dir).catch(() => [])).sort();
    for (const name of names) {
      if (name === ".git") continue;
      const full = join(dir, name);
      const st = await lstat(full).catch(() => null);
      if (!st) continue;
      const rel = relative(ws, full);
      if (st.isDirectory()) {
        if (EXCLUDED_DIRS.includes(name)) {
          entries.push({ path: `${rel}/`, bytes: 0, type: "excluded-dir (not persisted)" });
          continue;
        }
        await walk(full);
      } else entries.push({ path: rel, bytes: st.size, type: st.isSymbolicLink() ? "symlink" : "file" });
      if (entries.length >= 500) return void (truncated = true);
    }
  }
  await walk(root);
  return { files: entries, truncated };
}

async function readFileTool(i: Record<string, unknown>) {
  const abs = await confined(i.path);
  const real = await realpath(abs);
  if (!(real === wsReal || real.startsWith(wsReal + sep))) throw new Error("path escapes the workspace");
  const text = await readFile(real, "utf8");
  const offset = Math.max(0, Number(i.offset ?? 0) | 0);
  const max = Math.min(60_000, Math.max(100, Number(i.maxChars ?? 20_000) | 0));
  const slice = text.slice(offset, offset + max);
  return { path: relative(ws, abs), totalChars: text.length, offset, returnedChars: slice.length, truncated: offset + slice.length < text.length, content: slice };
}

async function writeFileTool(i: Record<string, unknown>) {
  const abs = await confined(i.path, { forWrite: true });
  const content = String(i.content ?? "");
  await mkdir(dirname(abs), { recursive: true });
  await confined(i.path, { forWrite: true });
  await writeFile(abs, content);
  return { path: relative(ws, abs), bytes: Buffer.byteLength(content) };
}

async function replaceInFile(i: Record<string, unknown>) {
  const abs = await confined(i.path, { forWrite: true });
  const text = await readFile(abs, "utf8");
  const oldS = String(i.old ?? "");
  const count = oldS ? text.split(oldS).length - 1 : 0;
  if (count !== 1) throw new Error(`the old text occurs ${count} times; it must occur exactly once`);
  const next = text.replace(oldS, () => String(i.new ?? ""));
  await writeFile(abs, next);
  return { path: relative(ws, abs), bytes: Buffer.byteLength(next) };
}

function netNamespaceAvailable(): boolean {
  const r = spawnSync("unshare", ["-n", "true"], { timeout: 5000 });
  return r.status === 0;
}

function cleanEnv(): Record<string, string> {
  const env: Record<string, string> = {
    PATH: "/usr/local/bin:/usr/bin:/bin",
    HOME: home,
    TMPDIR: tmp,
    LANG: "C.UTF-8",
    TERM: "dumb",
    CI: "1",
  };
  for (const k of ["SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"])
    if (process.env[k]) env[k] = process.env[k]!;
  return env;
}

async function runCommand(i: Record<string, unknown>, policy: ExecInput["policy"]): Promise<Result["output"] & { __exit?: number }> {
  if (policy.execNetwork === "disabled") throw new Error("code execution is disabled by task policy");
  let argv = ["bash", "-c", String(i.command ?? "")];
  if (policy.execNetwork === "deny") {
    // The task requires commands with no network. Only run if a network
    // namespace can actually be created here; otherwise fail closed.
    if (!netNamespaceAvailable()) throw new Error("denied_by_policy: network-denied execution is unavailable on this platform (no network namespace); failing closed");
    argv = ["unshare", "-n", "--", ...argv];
  }
  const requested = Number(i.timeoutSec ?? policy.defaultTimeoutSec) || policy.defaultTimeoutSec;
  const budgetSec = Math.floor((remainingMs() - 15_000) / 1000);
  if (budgetSec < 5) throw new Error("this batch ran out of time before the command could start; call it again in a later turn");
  const timeoutSec = Math.max(1, Math.min(requested, policy.maxTimeoutSec, budgetSec));
  // Best-effort resource limits on the command's processes.
  const prl = spawnSync("prlimit", ["--version"]).status === 0;
  if (prl) argv = ["prlimit", "--fsize=268435456", "--nproc=1024", "--", ...argv];

  const started = Date.now();
  const child = spawn(argv[0]!, argv.slice(1), { cwd: ws, env: cleanEnv(), detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  let dropped = 0;
  child.stdout!.on("data", (d: Buffer) => (out.length < STREAM_KEEP ? (out += d.toString("utf8")) : (dropped += d.length)));
  child.stderr!.on("data", (d: Buffer) => (err.length < STREAM_KEEP ? (err += d.toString("utf8")) : (dropped += d.length)));
  let timedOut = false;
  const killGroup = () => {
    try {
      process.kill(-child.pid!, "SIGKILL");
    } catch {}
  };
  const timer = setTimeout(() => {
    timedOut = true;
    killGroup();
  }, timeoutSec * 1000);
  const closed = new Promise<void>((res) => child.on("close", () => res()));
  // The command ends when its shell exits, even if background processes still
  // hold the output pipes; those are killed with the process group.
  const { code, signal } = await new Promise<{ code: number | null; signal: string | null }>((res) => {
    child.on("error", (e) => {
      err += String(e);
      res({ code: -1, signal: null });
    });
    child.on("exit", (c, s) => res({ code: c, signal: s }));
  });
  clearTimeout(timer);
  await Promise.race([closed, Bun.sleep(300)]);
  killGroup();
  await Promise.race([closed, Bun.sleep(1000)]);
  child.stdout?.destroy();
  child.stderr?.destroy();
  const so = headTail(out);
  const se = headTail(err);
  const exitCode = timedOut ? 124 : (code ?? (signal ? 128 : -1));
  return {
    exitCode,
    timedOut,
    timeoutSec,
    signal: signal ?? undefined,
    stdout: so.text,
    stderr: se.text,
    outputTruncated: so.truncated || se.truncated || dropped > 0,
    durationMs: Date.now() - started,
    __exit: exitCode,
  };
}

function patchStats(root: string) {
  const numstat = gitOk(["diff", "--no-ext-diff", "--no-textconv", "--cached", "--numstat", root]).trim();
  const files: string[] = [];
  let added = 0;
  let removed = 0;
  for (const line of numstat ? numstat.split("\n") : []) {
    const [a, d, ...f] = line.split("\t");
    files.push(f.join("\t"));
    added += Number(a) || 0;
    removed += Number(d) || 0;
  }
  return { files, stats: { files: files.length, insertions: added, deletions: removed } };
}

async function exportArtifact(i: Record<string, unknown>) {
  if (i.kind === "document") {
    const abs = await confined(i.path);
    const real = await realpath(abs);
    if (!(real === wsReal || real.startsWith(wsReal + sep))) throw new Error("path escapes the workspace");
    const content = await readFile(real, "utf8");
    if (Buffer.byteLength(content) > DOC_CAP) throw new Error(`document is larger than ${DOC_CAP / 1024} KB`);
    return { content, files: [relative(ws, abs)], stats: { bytes: Buffer.byteLength(content) } };
  }
  gitOk(["add", "-A"]);
  const root = rootCommit();
  const content = gitOk(["diff", "--no-ext-diff", "--no-textconv", "--cached", "--binary", "--full-index", root]);
  if (!content.trim()) throw new Error("the workspace has no changes since its empty root; nothing to export");
  if (Buffer.byteLength(content) > PATCH_CAP) throw new Error(`patch is larger than ${PATCH_CAP / 1048576} MB; remove generated or vendored files`);
  return { content, ...patchStats(root) };
}

async function importArtifact(i: Record<string, unknown>, imports: ExecInput["imports"]) {
  const id = String(i.artifactId ?? "");
  const art = imports[id];
  if (!art) throw new Error("artifact content was not provided to this batch");
  if (art.kind === "document") {
    const dir = join(ws, ".amc-imports");
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${id.replace(/[^\w-]/g, "")}.txt`);
    await writeFile(file, art.content);
    return { artifactId: id, kind: "document", path: relative(ws, file), bytes: Buffer.byteLength(art.content) };
  }
  // Snapshot current work so a failed apply can be rolled back exactly.
  gitOk(["add", "-A"]);
  gitOk(["commit", "-q", "--allow-empty", "-m", `amc: work before importing ${id}`]);
  const patchFile = join(base, `${id}.patch`);
  await writeFile(patchFile, art.content);
  const r = git(["apply", "--3way", "--whitespace=nowarn", patchFile]);
  if (r.code !== 0) {
    git(["reset", "-q", "--hard", "HEAD"]);
    git(["clean", "-fdq"]);
    throw new Error(`patch did not apply (workspace left unchanged): ${clip((r.err || r.out).trim(), 3000)}`);
  }
  gitOk(["add", "-A"]);
  gitOk(["commit", "-q", "--allow-empty", "-m", `amc: import ${id}`]);
  const changed = gitOk(["show", "--no-ext-diff", "--name-only", "--format=", "HEAD"]).trim();
  return { artifactId: id, kind: "patch", applied: true, files: changed ? changed.split("\n").slice(0, 200) : [] };
}

function hostAllowed(host: string, domains: string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  if (!h || /^[\d.]+$/.test(h) || h.includes(":") || h === "localhost") return false;
  return domains.some((d) => {
    const dd = d.toLowerCase().replace(/^\*\./, "").replace(/\.$/, "");
    return h === dd || h.endsWith(`.${dd}`);
  });
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

async function webFetch(i: Record<string, unknown>, policy: ExecInput["policy"]) {
  let url: URL;
  try {
    url = new URL(String(i.url ?? ""));
  } catch {
    throw new Error("invalid URL");
  }
  const hops: string[] = [];
  for (let hop = 0; hop <= 3; hop++) {
    if (url.protocol !== "https:") throw new Error(`denied_by_policy: only https is allowed (${url.protocol})`);
    if (url.username || url.password) throw new Error("denied_by_policy: credentials in URLs are not allowed");
    if (!hostAllowed(url.hostname, policy.webDomains)) throw new Error(`denied_by_policy: ${url.hostname} is not on the task's web allowlist`);
    hops.push(url.toString());
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), Math.max(5_000, Math.min(30_000, remainingMs() - 10_000)));
    const res = await fetch(url, { redirect: "manual", signal: ctrl.signal, headers: { "user-agent": "AgentMissionControl/1.0", accept: "text/html,application/json,text/plain,*/*;q=0.5" } });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      clearTimeout(t);
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    let truncated = false;
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      if (size >= FETCH_CAP) {
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }
    }
    clearTimeout(t);
    const raw = Buffer.concat(chunks).subarray(0, FETCH_CAP).toString("utf8");
    const type = res.headers.get("content-type") ?? "";
    const body = /html/i.test(type) ? htmlToText(raw) : raw;
    return { url: url.toString(), status: res.status, contentType: type, redirects: hops.slice(0, -1), truncated, body: clip(body, 60_000) };
  }
  throw new Error("too many redirects (max 3)");
}

// ---------- probe ----------

function probe() {
  const kill = (() => {
    try {
      const c = spawn("sleep", ["30"], { detached: true, stdio: "ignore" });
      process.kill(-c.pid!, "SIGKILL");
      return true;
    } catch {
      return false;
    }
  })();
  return {
    netNamespace: netNamespaceAvailable(),
    privilegeDrop: spawnSync("setpriv", ["--reuid=65534", "--regid=65534", "--clear-groups", "true"], { timeout: 5000 }).status === 0,
    processKill: kill,
    execId: process.env._3B_EXEC_ID ?? "",
  };
}

// ---------- main ----------

const results: Result[] = [];
let restoreError: string | null = null;
try {
  await restoreWorkspace(input.workspace);
  wsReal = await realpath(ws);
} catch (e) {
  restoreError = e instanceof Error ? e.message : String(e);
}

for (const call of input.calls) {
  const started = Date.now();
  if (restoreError) {
    results.push({ toolCallId: call.toolCallId, ok: false, output: { error: restoreError } });
    continue;
  }
  if (remainingMs() < 10_000) {
    results.push({ toolCallId: call.toolCallId, ok: false, output: { error: "not run: the batch time budget was used up by earlier calls; call it again in a later turn" } });
    continue;
  }
  try {
    const i = (call.input ?? {}) as Record<string, unknown>;
    let output: Record<string, unknown>;
    let exitCode: number | undefined;
    switch (call.tool) {
      case "list_files":
        output = await listFiles(i);
        break;
      case "read_file":
        output = await readFileTool(i);
        break;
      case "write_file":
        output = await writeFileTool(i);
        break;
      case "replace_in_file":
        output = await replaceInFile(i);
        break;
      case "run_command": {
        const { __exit, ...rest } = await runCommand(i, input.policy);
        output = rest;
        exitCode = __exit;
        break;
      }
      case "export_artifact":
        output = await exportArtifact(i);
        break;
      case "import_artifact":
        output = await importArtifact(i, input.imports ?? {});
        break;
      case "web_fetch":
        output = await webFetch(i, input.policy);
        break;
      default:
        throw new Error(`the isolated tool runner does not implement ${call.tool}`);
    }
    results.push({ toolCallId: call.toolCallId, ok: call.tool === "run_command" ? exitCode === 0 : true, output, exitCode, durationMs: Date.now() - started });
  } catch (e) {
    results.push({ toolCallId: call.toolCallId, ok: false, output: { error: e instanceof Error ? e.message : String(e) }, durationMs: Date.now() - started });
  }
}

let workspace: string | null = null;
if (!restoreError) {
  const archived = await archiveWorkspace();
  workspace = archived.b64;
  if (archived.warning) for (const r of results) r.output.workspaceWarning = archived.warning;
}

process.stdout.write(
  JSON.stringify({
    type: "amc-exec-result",
    taskId: input.taskId,
    chainId: input.chainId,
    seq: input.seq,
    batchId: input.batchId,
    agentId: input.agentId,
    results,
    workspace,
    probe: probe(),
  })
);
await rm(base, { recursive: true, force: true }).catch(() => {});
process.exit(0);
