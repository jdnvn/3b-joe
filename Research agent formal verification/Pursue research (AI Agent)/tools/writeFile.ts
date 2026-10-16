import { tool } from "ai";
import { z } from "zod";
import { mkdir } from "node:fs/promises";
import { dirname, normalize } from "node:path";

const ROOT = "/storage/research";

export function resolveWorkspacePath(path: string): string {
  const full = normalize(`${ROOT}/${path}`);
  if (full !== ROOT && !full.startsWith(`${ROOT}/`))
    throw new Error("path escapes /storage/research");
  return full;
}

export default tool({
  description:
    "Write a file in the research workspace. Path is relative to /storage/research (e.g. 'ledger.md' or 'my-topic/paper.md'). Creates parent directories. Set append=true to append instead of overwrite.",
  inputSchema: z.object({
    path: z.string(),
    content: z.string(),
    append: z.boolean().optional(),
  }),
  execute: async ({ path, content, append }) => {
    const full = resolveWorkspacePath(path);
    await mkdir(dirname(full), { recursive: true });
    if (append) {
      const existing = (await Bun.file(full).exists())
        ? await Bun.file(full).text()
        : "";
      await Bun.write(full, existing + content);
    } else {
      await Bun.write(full, content);
    }
    return { ok: true, path: full, bytes: content.length };
  },
});
