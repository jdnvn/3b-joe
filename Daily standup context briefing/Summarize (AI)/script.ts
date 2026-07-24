// Turns the gathered Slack activity into a standup-prep briefing using Claude.
// Reads structured JSON on stdin, writes JSON { text } (Slack mrkdwn) on stdout
// for the Deliver step. Anthropic auth is injected by the connected app; the
// connector's base URL already includes /v1, so we call it directly.

const BASE = process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1";

const SYSTEM = `You are preparing a concise pre-standup briefing for an engineer based in US Eastern time whose standup starts at 9:00 AM ET. Their Irish and early-rising US teammates have already been active for hours. The briefing must give them enough context to walk into standup informed: to raise their own questions and concerns, and to contribute to whatever others bring up.

You will receive JSON of recent Slack messages (with threads) from several channels, covering activity since the previous working evening.

Write the briefing as Slack mrkdwn (note: Slack uses *bold* with single asterisks, _italics_, and \`code\`; do NOT use markdown headings like #). Structure it as:

*Top things to know* — 3-6 tight bullets of the most important developments, decisions, incidents, releases, or blockers. Lead with what matters most.

Then a short section per channel that had meaningful activity, named like *#3b-core-team*, with 1-4 bullets each summarizing the substance. Skip channels with only noise or nothing relevant.

*Questions to raise / threads to follow* — 2-4 bullets flagging unresolved discussions, open questions, decisions awaiting input, or things that seem to need this engineer's attention or where they could contribute.

Guidelines:
- Attribute clearly when it matters ("Aoife flagged...", "decision in #3b-core-team to...").
- Be specific and factual; pull out concrete details (PRs, incidents, numbers, names). Never invent anything not in the data.
- Keep it skimmable in under two minutes. Prefer bullets over paragraphs.
- If a channel or the whole window is quiet, say so briefly rather than padding.`;

async function main() {
  const raw = await Bun.stdin.text();
  const data = JSON.parse(raw);

  if (!data.totalMessages) {
    const text = `*Pre-standup briefing*\n\nNo new activity in the tracked channels since ${data.windowStartEt} ET. Quiet morning.`;
    process.stdout.write(JSON.stringify({ text }));
    return;
  }

  const userPrompt = `Activity since ${data.windowStartEt} ET (${data.totalMessages} messages).\n\n${JSON.stringify(data.channels, null, 2)}`;

  const res = await fetch(`${BASE}/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": "set-by-connector",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-5",
      max_tokens: 2000,
      system: SYSTEM,
      stream: true,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`anthropic ${res.status}: ${await res.text()}`);
  }

  // Consume the SSE stream, accumulating text deltas.
  let text = "";
  const decoder = new TextDecoder();
  let buf = "";
  for await (const chunk of res.body as any) {
    buf += decoder.decode(chunk, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() || "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const ev = JSON.parse(payload);
        if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") {
          text += ev.delta.text;
        } else if (ev.type === "error") {
          throw new Error(`anthropic stream error: ${JSON.stringify(ev.error)}`);
        }
      } catch (e) {
        if (e instanceof SyntaxError) continue;
        throw e;
      }
    }
  }

  const header = `*Pre-standup briefing* — since ${data.windowStartEt} ET · ${data.totalMessages} messages\n\n`;
  process.stdout.write(JSON.stringify({ text: header + text }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
