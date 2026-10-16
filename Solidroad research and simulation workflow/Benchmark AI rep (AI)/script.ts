import { createAnthropic } from "@ai-sdk/anthropic";
import { type ModelMessage, streamText } from "ai";
import { z } from "zod";
import { parseRequest, respond } from "./http";
import { TINES_KB } from "./kb";
import { loadScenario, simulationBrief } from "./scenario";

const BodySchema = z.object({
  scenarioId: z.string(),
  maxRepTurns: z.number().int().min(2).max(10).default(8),
});

const CLOSE_TOKEN = "[CONVERSATION_CLOSED]";

const req = parseRequest(await Bun.stdin.text());
if (req.method !== "POST") {
  respond(405, { error: "POST only" });
  process.exit(0);
}
const parsed = BodySchema.safeParse(JSON.parse(req.body || "{}"));
if (!parsed.success) {
  respond(400, { error: parsed.error.message });
  process.exit(0);
}
const { scenarioId, maxRepTurns } = parsed.data;
const scenario = loadScenario(scenarioId);

const anthropic = createAnthropic({
  baseURL: process.env.ANTHROPIC_BASE_URL,
  apiKey: "set-by-connector",
});

const customerSystem = [
  "You are role-playing a customer contacting Tines support. Stay in character; never mention the simulation or that you are an AI.",
  "Reveal the held-back facts only when the rep asks a question that would surface them. Never volunteer the root cause or do the rep's job.",
  "Behave at the stated difficulty, but let a genuinely good rep earn a good outcome.",
  `When your goal is met, or the rep has clearly committed to an owned next step, close the conversation and end your final message with ${CLOSE_TOKEN}.`,
  "Keep replies under about 120 words.",
  "",
  simulationBrief(scenario),
].join("\n");

const repSystem = [
  "You are a support rep at Tines, a workflow automation and case management platform, handling a live customer conversation.",
  "Diagnose before you prescribe: ask for the specific facts you need (story, action, error body, what changed recently, where things are defined) rather than guessing.",
  "Be accurate — only state product behaviour supported by the knowledge base below. Never ask for secret values. Never promise credits, dates, or fixes you don't control; escalate per process instead.",
  "Acknowledge business impact, stay calm under pressure, and always end with clear next steps and ownership.",
  "Match the customer's channel and keep replies concise.",
  TINES_KB,
].join("\n");

async function say(system: string, messages: ModelMessage[]): Promise<string> {
  const result = streamText({
    model: anthropic("claude-sonnet-5"),
    system,
    messages,
    maxOutputTokens: 700,
    providerOptions: { anthropic: { thinking: { type: "disabled" } } },
    onError: ({ error }) => {
      console.error("benchmark stream error:", error);
    },
  });
  const text = (await result.text).trim();
  if (!text) throw new Error("empty model reply");
  return text;
}

// One conversation, two views: each side sees its own lines as `assistant` and
// the other side's as `user`.
const transcript: { role: "customer" | "rep"; text: string }[] = [];
function viewFor(side: "customer" | "rep"): ModelMessage[] {
  const messages: ModelMessage[] = transcript.map((t) => ({
    role: t.role === side ? ("assistant" as const) : ("user" as const),
    content: t.text,
  }));
  if (messages.length === 0 || messages[0].role !== "user") {
    messages.unshift({
      role: "user",
      content:
        side === "customer"
          ? "The support conversation is opening now. Send your first message to support, in character."
          : "The customer has contacted support.",
    });
  }
  return messages;
}

let closed = false;
const opening = await say(customerSystem, viewFor("customer"));
transcript.push({ role: "customer", text: opening.replaceAll(CLOSE_TOKEN, "").trim() });

for (let turn = 0; turn < maxRepTurns && !closed; turn++) {
  const repLine = await say(repSystem, viewFor("rep"));
  transcript.push({ role: "rep", text: repLine });
  console.error(`rep turn ${turn + 1} done`);

  const customerLine = await say(customerSystem, viewFor("customer"));
  closed = customerLine.includes(CLOSE_TOKEN);
  transcript.push({
    role: "customer",
    text: customerLine.replaceAll(CLOSE_TOKEN, "").trim(),
  });
}

respond(200, { scenarioId, closed, transcript });
