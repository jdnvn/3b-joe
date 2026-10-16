import { tool } from "ai";
import { z } from "zod";
import { readdirSync, statSync } from "node:fs";
import { resolveWorkspacePath } from "./writeFile";

function walk(dir: string, prefix: string, out: string[], depth: number) {
  if (depth > 6 || out.length > 500) return;
  let entries: string[] = [];
  try {
    entries = readdirSync(dir).sort();
  } catch {
    return;
  }
  for (const e of entries) {
    const full = `${dir}/${e}`;
    const rel = prefix ? `${prefix}/${e}` : e;
    try {
      const st = statSync(full);
      if (st.isDirectory()) {
        out.push(`${rel}/`);
        walk(full, rel, out, depth + 1);
      } else {
        out.push(`${rel} (${st.size} bytes)`);
      }
    } catch {}
  }
}

export default tool({
  description:
    "List the research workspace recursively. Optional path narrows to a subdirectory (relative to /storage/research).",
  inputSchema: z.object({ path: z.string().optional() }),
  execute: async ({ path }) => {
    const out: string[] = [];
    walk(resolveWorkspacePath(path ?? ""), "", out, 0);
    return { entries: out };
  },
});
