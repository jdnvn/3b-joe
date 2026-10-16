const MODEL = "claude-sonnet-4-5-20250929";

export async function extract<T>(opts: {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  toolName: string;
  maxTokens?: number;
}): Promise<T> {
  const res = await fetch(`${process.env.ANTHROPIC_BASE_URL}/messages`, {
    method: "POST",
    headers: {
      "x-api-key": "placeholder",
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: opts.maxTokens ?? 2000,
      system: opts.system,
      tools: [{ name: opts.toolName, description: "Record the structured result.", input_schema: opts.schema }],
      tool_choice: { type: "tool", name: opts.toolName },
      messages: [{ role: "user", content: opts.prompt }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 500)}`);
  }

  const payload = (await res.json()) as { content: Array<{ type: string; name?: string; input?: unknown }> };
  const block = payload.content.find((c) => c.type === "tool_use" && c.name === opts.toolName);
  if (!block?.input) throw new Error("Model returned no structured result");
  return block.input as T;
}

export function requestBody(raw: string): Record<string, any> {
  const trimmed = raw.trimStart();
  const isHttp = /^(HTTP\/|[A-Z]+ \/)/.test(trimmed);
  if (!isHttp) return JSON.parse(trimmed || "{}");
  const blank = trimmed.search(/\r?\n\r?\n/);
  const body = blank === -1 ? "" : trimmed.slice(blank).replace(/^\r?\n\r?\n/, "");
  return JSON.parse(body || "{}");
}
