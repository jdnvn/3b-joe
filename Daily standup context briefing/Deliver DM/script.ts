// Delivers the briefing as a Slack DM to the target user. Reads { text } on
// stdin, resolves the user by email, opens a DM channel, and posts. Slack auth
// is injected by the connected Slack app.

const SLACK = "https://slack.com/api";
const TARGET_EMAIL = "jdonovan@tines.io";

async function slackGet(method: string, params: Record<string, string>) {
  const url = new URL(`${SLACK}/${method}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url);
  const json = await res.json();
  if (!json.ok) throw new Error(`slack ${method} failed: ${json.error}`);
  return json;
}

async function slackPost(method: string, body: any) {
  const res = await fetch(`${SLACK}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`slack ${method} failed: ${json.error}`);
  return json;
}

async function main() {
  const raw = await Bun.stdin.text();
  const { text } = JSON.parse(raw);
  if (!text) {
    console.error("no text to deliver");
    return;
  }

  const user = await slackGet("users.lookupByEmail", { email: TARGET_EMAIL });
  const userId = user.user.id;

  await slackPost("chat.postMessage", {
    channel: userId,
    text,
    unfurl_links: false,
    unfurl_media: false,
  });

  console.error(`delivered briefing to ${TARGET_EMAIL} (${userId})`);
  process.stdout.write("ok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
