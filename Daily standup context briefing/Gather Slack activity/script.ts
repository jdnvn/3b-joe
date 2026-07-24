// Gathers recent messages from the target Slack channels since the previous
// working evening, resolves user/channel names, and emits structured JSON for
// the Summarize step. Slack auth is injected by the connected Slack app.

const CHANNELS = ["3b-core-team", "3b-eng-chatz", "3b-builders", "3b-feedback"];

const SLACK = "https://slack.com/api";

async function slack(method: string, params: Record<string, string> = {}) {
  const url = new URL(`${SLACK}/${method}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`slack ${method} failed: ${json.error}`);
  return json;
}

// --- window: previous working day 18:00 America/New_York ---

function etOffsetMinutes(d: Date): number {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    timeZoneName: "shortOffset",
  })
    .formatToParts(d)
    .find((p) => p.type === "timeZoneName")!.value;
  const m = name.match(/GMT([+-]\d+)(?::(\d+))?/);
  if (!m) return -300;
  const h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  return h * 60 + (h < 0 ? -min : min);
}

function etParts(d: Date) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)!.value;
  return {
    y: parseInt(get("year"), 10),
    mo: parseInt(get("month"), 10),
    d: parseInt(get("day"), 10),
    wd: get("weekday"), // Mon, Tue, ...
  };
}

function windowStartMs(now: Date): number {
  // Step back from today to the previous weekday.
  let d = new Date(now);
  d.setUTCDate(d.getUTCDate() - 1);
  for (let i = 0; i < 7; i++) {
    const wd = etParts(d).wd;
    if (wd !== "Sat" && wd !== "Sun") break;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  const { y, mo, d: day } = etParts(d);
  // 18:00 ET wall-clock -> UTC ms
  const guess = Date.UTC(y, mo - 1, day, 18, 0, 0);
  const off = etOffsetMinutes(new Date(guess));
  return guess - off * 60000;
}

async function listAllChannels() {
  const map = new Map<string, string>(); // name -> id
  let cursor = "";
  do {
    const params: Record<string, string> = {
      types: "public_channel,private_channel",
      limit: "1000",
      exclude_archived: "true",
    };
    if (cursor) params.cursor = cursor;
    const res = await slack("conversations.list", params);
    for (const c of res.channels) map.set(c.name, c.id);
    cursor = res.response_metadata?.next_cursor || "";
  } while (cursor);
  return map;
}

async function buildUserMap(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let cursor = "";
  do {
    const params: Record<string, string> = { limit: "1000" };
    if (cursor) params.cursor = cursor;
    const res = await slack("users.list", params);
    for (const u of res.members) {
      map.set(u.id, u.profile?.display_name || u.real_name || u.name || u.id);
    }
    cursor = res.response_metadata?.next_cursor || "";
  } while (cursor);
  return map;
}

async function history(channelId: string, oldest: string) {
  try {
    await slack("conversations.join", { channel: channelId });
  } catch {
    // private channel or already a member — history will surface real access errors
  }
  const out: any[] = [];
  let cursor = "";
  do {
    const params: Record<string, string> = {
      channel: channelId,
      oldest,
      limit: "200",
      inclusive: "false",
    };
    if (cursor) params.cursor = cursor;
    const res = await slack("conversations.history", params);
    out.push(...res.messages);
    cursor = res.response_metadata?.next_cursor || "";
  } while (cursor);
  return out;
}

async function replies(channelId: string, ts: string, oldest: string) {
  const res = await slack("conversations.replies", {
    channel: channelId,
    ts,
    oldest,
    limit: "200",
  });
  // First element is the parent; return only replies newer than oldest.
  return (res.messages || []).slice(1);
}

function resolveMentions(text: string, users: Map<string, string>): string {
  const resolved = (text || "")
    .replace(/<@([A-Z0-9]+)>/g, (_, id) => `@${users.get(id) || id}`)
    .replace(/<#[A-Z0-9]+\|([^>]+)>/g, (_, name) => `#${name}`)
    .replace(/<(https?:[^|>]+)\|([^>]+)>/g, (_, url, label) => label)
    .replace(/<(https?:[^>]+)>/g, (_, url) => url);
  // Keep long pastes / logs from bloating the prompt.
  return resolved.length > 600 ? resolved.slice(0, 600) + " …[truncated]" : resolved;
}

function fmtTime(ts: string): string {
  return new Date(parseFloat(ts) * 1000).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function main() {
  const now = new Date();
  const startMs = windowStartMs(now);
  const oldest = (startMs / 1000).toFixed(6);

  const [channelMap, users] = await Promise.all([
    listAllChannels(),
    buildUserMap(),
  ]);

  const channels: any[] = [];
  for (const name of CHANNELS) {
    const id = channelMap.get(name);
    if (!id) {
      console.error(`channel #${name} not found or bot not a member`);
      channels.push({ name, error: "not found / bot not in channel", messages: [] });
      continue;
    }
    const msgs = await history(id, oldest).catch((e) => {
      console.error(`#${name}: ${e.message}`);
      return null;
    });
    if (msgs === null) {
      channels.push({ name, error: "no access (invite the bot to this channel)", messages: [] });
      continue;
    }
    // chronological
    msgs.sort((a, b) => parseFloat(a.ts) - parseFloat(b.ts));
    const formatted: any[] = [];
    for (const m of msgs) {
      if (m.subtype && m.subtype !== "thread_broadcast" && !m.text) continue;
      const entry: any = {
        author: users.get(m.user) || m.username || m.bot_id || "unknown",
        time: fmtTime(m.ts),
        text: resolveMentions(m.text, users),
      };
      if (m.reply_count && m.thread_ts === m.ts) {
        const reps = await replies(id, m.ts, oldest);
        entry.replies = reps.map((r: any) => ({
          author: users.get(r.user) || r.username || "unknown",
          time: fmtTime(r.ts),
          text: resolveMentions(r.text, users),
        }));
      }
      if (entry.text || entry.replies?.length) formatted.push(entry);
    }
    channels.push({ name, messages: formatted });
  }

  const totalMsgs = channels.reduce(
    (n, c) => n + c.messages.length + c.messages.reduce((k: number, m: any) => k + (m.replies?.length || 0), 0),
    0,
  );

  const output = {
    windowStart: new Date(startMs).toISOString(),
    windowStartEt: new Date(startMs).toLocaleString("en-US", {
      timeZone: "America/New_York",
      dateStyle: "medium",
      timeStyle: "short",
    }),
    generatedAt: now.toISOString(),
    totalMessages: totalMsgs,
    channels,
  };

  console.error(`window since ${output.windowStartEt} ET, ${totalMsgs} messages`);
  process.stdout.write(JSON.stringify(output));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
