import { tool } from "ai";
import { z } from "zod";

const MAX_OUTPUT = 8_000;

// The agent's code lab. Commands run in their own session (setsid) so the whole
// process group can be killed on timeout — a backgrounded child holding the
// stdout pipe must never hang the agent loop past the step's wall clock.
export default tool({
  description:
    "Run a shell command in the sandbox (POSIX tools plus `bun` for TypeScript/JS). Use it to write and run experiments, benchmarks, and prototypes. Working directory defaults to /storage/research. Hard timeout (default 60s, max 120s); output truncated to 8k chars per stream. Don't launch background processes — they are killed when the command returns.",
  inputSchema: z.object({
    command: z.string().describe("Shell command, executed with sh -c"),
    cwd: z.string().optional().describe("Working directory (default /storage/research)"),
    timeoutSeconds: z.number().int().min(1).max(120).optional(),
  }),
  execute: async ({ command, cwd, timeoutSeconds }) => {
    const bunDir = process.cwd();
    const proc = Bun.spawn(["setsid", "sh", "-c", command], {
      cwd: cwd ?? "/storage/research",
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, PATH: `${bunDir}:${process.env.PATH ?? ""}` },
    });
    const timeout = (timeoutSeconds ?? 60) * 1000;
    let timedOut = false;
    const killGroup = () => {
      timedOut = true;
      try {
        process.kill(-proc.pid, "SIGKILL");
      } catch {}
      try {
        proc.kill(9);
      } catch {}
    };
    const timer = setTimeout(killGroup, timeout);
    // Belt and braces: even if a stray grandchild keeps a pipe open, give up on
    // reading 10s after the kill instead of hanging the loop.
    const deadline = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), timeout + 10_000)
    );
    const gathered = Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    const result = await Promise.race([gathered, deadline]);
    clearTimeout(timer);
    if (result === null) {
      killGroup();
      return {
        exitCode: null,
        timedOut: true,
        stdout: "",
        stderr: "output unavailable: command killed after timeout",
      };
    }
    const [stdout, stderr, exitCode] = result;
    const clip = (s: string) =>
      s.length > MAX_OUTPUT ? s.slice(0, MAX_OUTPUT) + "\n…[truncated]" : s;
    return { exitCode, timedOut, stdout: clip(stdout), stderr: clip(stderr) };
  },
});
