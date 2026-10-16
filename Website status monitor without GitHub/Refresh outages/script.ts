const HISTORY_PAGES = 5;
const DAY_MS = 86_400_000;
const IMPACT_WEIGHT: Record<string, number> = { minor: 1, major: 2, critical: 3 };

type HistoryIncident = { code: string; impact: string };

type Incident = {
  id: string;
  name: string;
  impact: string;
  started_at: string | null;
  created_at: string;
  resolved_at: string | null;
  shortlink: string | null;
};

async function historyCodes(): Promise<string[]> {
  const codes = new Set<string>();
  for (let page = 1; page <= HISTORY_PAGES; page++) {
    const res = await fetch(`https://www.githubstatus.com/history.json?page=${page}`);
    if (!res.ok) throw new Error(`history page ${page}: ${res.status}`);
    const body = (await res.json()) as { months: { incidents: HistoryIncident[] }[] };
    for (const month of body.months ?? []) {
      for (const incident of month.incidents ?? []) {
        if (incident.impact === "maintenance" || incident.impact === "none") continue;
        codes.add(incident.code);
      }
    }
  }
  return [...codes];
}

async function incident(code: string): Promise<Incident> {
  const res = await fetch(`https://www.githubstatus.com/incidents/${code}.json`);
  if (!res.ok) throw new Error(`incident ${code}: ${res.status}`);
  return (await res.json()) as Incident;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

const now = Date.now();
const windowStart = now - 364 * DAY_MS;

const codes = await historyCodes();
console.error(`incidents listed: ${codes.length}`);
const incidents = await mapLimit(codes, 8, incident);

type DayStat = {
  date: string;
  hours: number;
  incidents: number;
  worstImpact: string;
  names: { name: string; impact: string; hours: number; url: string | null }[];
};

const days = new Map<string, DayStat>();

for (const inc of incidents) {
  if (inc.impact === "maintenance" || inc.impact === "none") continue;
  const start = Date.parse(inc.started_at ?? inc.created_at);
  const end = inc.resolved_at ? Date.parse(inc.resolved_at) : now;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;

  // An incident can span midnight, so credit each day only the minutes it actually covers.
  for (let cursor = start; cursor < end; ) {
    const midnight = Date.parse(`${dayKey(cursor)}T00:00:00.000Z`) + DAY_MS;
    const sliceEnd = Math.min(end, midnight);
    if (cursor >= windowStart) {
      const key = dayKey(cursor);
      const stat = days.get(key) ?? {
        date: key,
        hours: 0,
        incidents: 0,
        worstImpact: "minor",
        names: [],
      };
      stat.hours += (sliceEnd - cursor) / 3_600_000;
      if ((IMPACT_WEIGHT[inc.impact] ?? 0) > (IMPACT_WEIGHT[stat.worstImpact] ?? 0)) {
        stat.worstImpact = inc.impact;
      }
      if (!stat.names.some((n) => n.url === inc.shortlink && n.name === inc.name)) {
        stat.incidents += 1;
        stat.names.push({
          name: inc.name,
          impact: inc.impact,
          hours: (end - start) / 3_600_000,
          url: inc.shortlink,
        });
      }
      days.set(key, stat);
    }
    cursor = sliceEnd;
  }
}

const ordered = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
const totalHours = ordered.reduce((sum, d) => sum + d.hours, 0);
const worst = ordered.reduce<DayStat | null>((acc, d) => (!acc || d.hours > acc.hours ? d : acc), null);

const payload = {
  generatedAt: new Date(now).toISOString(),
  windowStart: dayKey(windowStart),
  windowEnd: dayKey(now),
  totalHours: Math.round(totalHours * 10) / 10,
  daysWithIncidents: ordered.length,
  worstDay: worst && { date: worst.date, hours: Math.round(worst.hours * 10) / 10 },
  days: ordered.map((d) => ({
    date: d.date,
    hours: Math.round(d.hours * 100) / 100,
    incidents: d.incidents,
    worstImpact: d.worstImpact,
    names: d.names.map((n) => ({ ...n, hours: Math.round(n.hours * 100) / 100 })),
  })),
};

await Bun.write("/storage/github_outages/outages.json", JSON.stringify(payload));
console.error(`${payload.totalHours}h across ${payload.daysWithIncidents} days`);
process.stdout.write(JSON.stringify({ ok: true, totalHours: payload.totalHours, days: payload.daysWithIncidents }));
