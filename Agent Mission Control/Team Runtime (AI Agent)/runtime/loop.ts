import { type ModelMessage, stepCountIs, streamText, type Tool, type ToolSet } from "ai";
import { z } from "zod";
import { readAgentConfig } from "./config";
import { resolveModel } from "./model";
import type { ResponseStream } from "./response";
import { streamResponse } from "./streamResponse";
import { emptyUsage, readHistory } from "./transcript";
import { loadTools } from "./tools";

// The platform kills the step at work.timeoutMs (capped at 5 minutes); we stop a
// little under it so the transcript is persisted before we're killed.
const WALL_CLOCK_MS = 270 * 1000;
const SYSTEM_FALLBACK = "You are a helpful assistant.";

// Per-instance overrides. Mission control runs many agent instances from one
// implementation: each instance brings its own instructions (role + persona),
// its policy-filtered tool set, its own effort and output cap, and a wall clock
// that never outlives the task deadline. Omitted fields fall back to the
// template behaviour (system.md, tools/, model.json).
export type AgentOverrides = {
  system?: string;
  tools?: ToolSet;
  effort?: string;
  maxOutputTokens?: number;
  maxSteps?: number;
  wallClockMs?: number;
};

export async function runAgent({
  message,
  context,
  transcriptFile,
  out,
  interactive,
  overrides = {},
}: {
  message: string | null;
  context: unknown;
  transcriptFile: string;
  out: ResponseStream;
  interactive: boolean;
  overrides?: AgentOverrides;
}): Promise<void> {
  let system = overrides.system?.trim();
  if (!system) {
    const systemFile = Bun.file("system.md");
    system = (await systemFile.exists())
      ? (await systemFile.text()).trim() || SYSTEM_FALLBACK
      : SYSTEM_FALLBACK;
  }
  const { model: baseModelConfig, limits } = await readAgentConfig();
  const modelConfig = overrides.effort
    ? { ...baseModelConfig, effort: overrides.effort }
    : baseModelConfig;
  const maxSteps = Math.min(limits.maxSteps, overrides.maxSteps ?? limits.maxSteps);
  const maxOutputTokens = Math.min(
    limits.maxOutputTokens,
    overrides.maxOutputTokens ?? limits.maxOutputTokens
  );
  const history = await readHistory(transcriptFile);
  // maxSteps is the budget across every run of the conversation; a run that
  // finds it spent must not call the model, only report the terminal error.
  const remainingSteps = maxSteps - history.steps;
  if (remainingSteps <= 0) {
    out.event({
      type: "error",
      error: `maxSteps budget exhausted: ${history.steps} model requests used of ${maxSteps}`,
    });
    out.event({
      type: "done",
      totals: emptyUsage(),
      text: "",
      turn: history.steps,
    });
    return;
  }
  const { model, providerOptions, prepareTools, prepareMessages } =
    await resolveModel(modelConfig);
  const toolSet = overrides.tools ?? (await loadTools());
  const tools = Object.fromEntries(
    Object.entries(prepareTools(toolSet)).map(([name, tool]) => [
      name,
      {
        ...tool,
        contextSchema: tool.contextSchema ?? z.object({ value: z.unknown() }),
      },
    ])
  ) as Record<string, Tool<unknown, unknown, { value: unknown }>>;

  // A null message is a self-loop continuation: the transcript already ends
  // with the pending tool results, so the model picks up mid-task with no new
  // user turn — exactly as if the loop had never left the step.
  if (message !== null) out.event({ type: "user-message", text: message });

  const userMessage: ModelMessage | null =
    message === null ? null : { role: "user", content: message };
  const messages: ModelMessage[] = userMessage
    ? [...history.messages, userMessage]
    : [...history.messages];
  // Provider-specific shaping (e.g. Bedrock prompt-cache points) mutates the
  // array in place before sending.
  prepareMessages(messages);

  const controller = new AbortController();
  const wallClockMs = Math.max(
    5_000,
    Math.min(WALL_CLOCK_MS, overrides.wallClockMs ?? WALL_CLOCK_MS)
  );
  const wallClock = setTimeout(() => controller.abort(), wallClockMs);
  wallClock.unref();
  const startedAt = Date.now();

  const result = streamText({
    model,
    instructions: system,
    messages,
    tools,
    providerOptions,
    maxOutputTokens,
    // An interactive run answers the caller's turn in one go; an async run makes
    // exactly one model request and relies on the self-loop to continue.
    stopWhen: stepCountIs(interactive ? remainingSteps : 1),
    abortSignal: controller.signal,
    toolsContext: Object.fromEntries(
      Object.keys(tools).map((name) => [name, { value: context }])
    ),
    onError: () => {},
  });

  try {
    await streamResponse({
      stream: result,
      controller,
      out,
      transcriptFile,
      userMessage,
      startedAt,
      startTurn: history.steps,
      tokenBudget: limits.tokenBudget,
    });
  } finally {
    clearTimeout(wallClock);
  }
}
