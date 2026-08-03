const STORE = "/storage/briefing/latest.json";

type Event = {
  title: string;
  start: string | null;
  end: string | null;
  allDay: boolean;
  location: string | null;
  attendees: number;
  organizer: string | null;
  link: string | null;
  status: string | null;
};

type Item = {
  title: string;
  repo: string;
  number: number;
  url: string;
  updatedAt: string;
  createdAt: string;
  draft: boolean;
  comments: number;
};

async function gh(path: string): Promise<any> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "3b-morning-briefing" },
  });
  if (!res.ok) throw new Error(`GitHub ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

function repoOf(item: any): string {
  const m = /repos\/([^/]+\/[^/]+)$/.exec(item.repository_url ?? "");
  return m ? m[1] : "unknown";
}

async function search(query: string): Promise<Item[]> {
  const data = await gh(`/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=15`);
  return (data.items ?? []).map((i: any) => ({
    title: i.title,
    repo: repoOf(i),
    number: i.number,
    url: i.html_url,
    updatedAt: i.updated_at,
    createdAt: i.created_at,
    draft: Boolean(i.draft),
    comments: i.comments ?? 0,
  }));
}

async function calendar(): Promise<Event[]> {
  const now = new Date();
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);

  const params = new URLSearchParams({
    timeMin: start.toISOString(),
    timeMax: end.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "50",
  });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`,
  );
  if (!res.ok) throw new Error(`Calendar failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return (data.items ?? [])
    .filter((e: any) => e.status !== "cancelled")
    .map((e: any) => ({
      title: e.summary ?? "(no title)",
      start: e.start?.dateTime ?? e.start?.date ?? null,
      end: e.end?.dateTime ?? e.end?.date ?? null,
      allDay: !e.start?.dateTime,
      location: e.location ?? null,
      attendees: (e.attendees ?? []).length,
      organizer: e.organizer?.email ?? null,
      link: e.htmlLink ?? null,
      status: (e.attendees ?? []).find((a: any) => a.self)?.responseStatus ?? null,
    }));
}

async function summarize(payload: unknown): Promise<{ headline: string; summary: string; priorities: string[] }> {
  const res = await fetch(`${process.env.ANTHROPIC_BASE_URL}/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": "injected-by-proxy",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-5",
      max_tokens: 1200,
      system:
        "You write a crisp morning briefing for a busy software engineer. Be specific and concrete, never generic. Reference actual meeting and PR titles. Respond with JSON only, matching: {\"headline\": string (max 12 words), \"summary\": string (3-5 sentences), \"priorities\": string[] (2-5 short imperative items)}.",
      messages: [
        {
          role: "user",
          content: `Today's calendar and GitHub state as JSON:\n\n${JSON.stringify(payload)}\n\nWrite the briefing JSON.`,
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  const text = (data.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(json);
}

const me = await gh("/user");
const login = me.login as string;

const [events, reviewRequested, myPrs, assigned] = await Promise.all([
  calendar(),
  search(`is:open is:pr review-requested:${login} archived:false`),
  search(`is:open is:pr author:${login} archived:false`).then((items) =>
    items.filter((i) => !i.title.startsWith("[preview tenant]")),
  ),
  search(`is:open is:issue assignee:${login} archived:false`),
]);

const payload = {
  login,
  today: new Date().toISOString().slice(0, 10),
  events,
  github: { reviewRequested, myPrs, assigned },
};

const briefing = await summarize(payload);

const record = { ...payload, briefing, generatedAt: new Date().toISOString() };
await Bun.write(STORE, JSON.stringify(record));

console.error(
  `briefing built: ${events.length} events, ${reviewRequested.length} reviews, ${myPrs.length} prs, ${assigned.length} issues`,
);
console.log(JSON.stringify({ ok: true, generatedAt: record.generatedAt }));
