// Team Runtime entry point. Every execution is one scheduler tick for one task
// (see amc/tick.ts). Inputs arrive only through links — this step has no route:
//   - a Mission Commands HTTP response whose body carries { kick: { taskId } }
//   - this step's own previous output { type: "amc-tick", ... } (self-loop)
//   - an Isolated Tool Runner result { type: "amc-exec-result", ... }
// Anything else (including the Tool Runner's own input echoed through the link
// fan-out) is ignored. Stale or rival inputs are rejected by the task lease.
//
// stdout is the next link payload: an amc-tick (continue the chain), an
// amc-exec batch (picked up by the Isolated Tool Runner; ignored here), or
// nothing, which ends the chain.
import { tick } from "./amc/tick";

const raw = await Bun.stdin.text();
const systemFile = Bun.file("system.md");
const baseSystem = (await systemFile.exists()) ? (await systemFile.text()).trim() : "";

try {
  const next = await tick(raw, baseSystem);
  if (next) process.stdout.write(next);
  process.exit(0);
} catch (e) {
  // A failed tick does not publish state; the lease expires and the owner can
  // recover the task from Mission Control. Exit nonzero so the failure is
  // visible in the run history.
  console.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
  process.exit(1);
}
