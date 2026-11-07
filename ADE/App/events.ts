export type Item =
  | { kind: "prompt"; text: string; ts: number }
  | { kind: "text"; text: string }
  | { kind: "thinking"; text: string }
  | { kind: "tool"; id: string; name: string; summary: string; input: unknown; result?: string; error?: boolean }
  | { kind: "result"; ok: boolean; text?: string; cost?: number; ms?: number; turns?: number }
  | { kind: "note"; text: string };

const str = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v, null, 2));

function summarize(name: string, input: any): string {
  const pick =
    input?.command ?? input?.file_path ?? input?.path ?? input?.pattern ?? input?.url ?? input?.description ?? input?.query;
  if (typeof pick === "string") return pick.split("\n")[0];
  if (name === "TodoWrite" && Array.isArray(input?.todos)) return `${input.todos.length} todos`;
  return JSON.stringify(input ?? {}).slice(0, 120);
}

function resultText(content: unknown): string {
  if (Array.isArray(content)) return content.map((c: any) => (c?.type === "text" ? c.text : str(c))).join("\n");
  return str(content ?? "");
}

export function build(events: any[]): Item[] {
  const items: Item[] = [];
  const tools = new Map<string, Extract<Item, { kind: "tool" }>>();
  const tool = (id: string, name: string, input: unknown) => {
    const item = { kind: "tool" as const, id, name, summary: summarize(name, input), input };
    tools.set(id, item);
    items.push(item);
    return item;
  };

  for (const e of events) {
    switch (e?.type) {
      case "ade_turn":
        items.push({ kind: "prompt", text: e.prompt, ts: e.ts });
        break;
      case "ade_raw":
        if (e.text.trim()) items.push({ kind: "note", text: e.text });
        break;
      case "system":
        if (e.subtype === "init") items.push({ kind: "note", text: `${e.model} · ${e.cwd}` });
        break;
      case "assistant":
        for (const c of e.message?.content ?? []) {
          if (c.type === "text" && c.text.trim()) items.push({ kind: "text", text: c.text });
          else if (c.type === "thinking" && c.thinking?.trim()) items.push({ kind: "thinking", text: c.thinking });
          else if (c.type === "tool_use") tool(c.id, c.name, c.input);
        }
        break;
      case "user":
        for (const c of e.message?.content ?? []) {
          const t = c.type === "tool_result" && tools.get(c.tool_use_id);
          if (t) Object.assign(t, { result: resultText(c.content), error: !!c.is_error });
        }
        break;
      case "result":
        items.push({
          kind: "result",
          ok: e.subtype === "success" && !e.is_error,
          text: e.subtype === "success" ? undefined : e.result,
          cost: e.total_cost_usd,
          ms: e.duration_ms,
          turns: e.num_turns,
        });
        break;
      case "item.started":
      case "item.completed": {
        const it = e.item ?? {};
        if (it.type === "agent_message" && e.type === "item.completed") items.push({ kind: "text", text: it.text });
        else if (it.type === "reasoning" && e.type === "item.completed") items.push({ kind: "thinking", text: it.text });
        else if (it.type === "command_execution") {
          const t = tools.get(it.id) ?? tool(it.id, "Bash", { command: it.command });
          if (e.type === "item.completed") Object.assign(t, { result: it.aggregated_output, error: it.exit_code !== 0 });
        } else if (it.type === "file_change" && e.type === "item.completed") {
          const t = tool(it.id, "Edit", { changes: it.changes });
          t.summary = (it.changes ?? []).map((c: any) => `${c.kind} ${c.path}`).join(", ");
        }
        break;
      }
      case "turn.completed":
        items.push({ kind: "result", ok: true });
        break;
      case "turn.failed":
        items.push({ kind: "result", ok: false, text: e.error?.message });
        break;
    }
  }
  return items;
}
