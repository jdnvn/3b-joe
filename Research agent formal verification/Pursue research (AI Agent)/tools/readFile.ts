import { tool } from "ai";
import { z } from "zod";
import { resolveWorkspacePath } from "./writeFile";

export default tool({
  description:
    "Read a file from the research workspace. Path is relative to /storage/research. Returns up to 40k chars from the given offset.",
  inputSchema: z.object({
    path: z.string(),
    offset: z.number().int().min(0).optional(),
  }),
  execute: async ({ path, offset }) => {
    const file = Bun.file(resolveWorkspacePath(path));
    if (!(await file.exists())) return { error: "not found" };
    const text = await file.text();
    const start = offset ?? 0;
    return {
      totalChars: text.length,
      truncated: text.length > start + 40_000,
      text: text.slice(start, start + 40_000),
    };
  },
});
