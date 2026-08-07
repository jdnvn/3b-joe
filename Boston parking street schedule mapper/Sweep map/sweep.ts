export type Schedule = {
  street: string;
  hood: string;
  side: string;
  from: string;
  to: string;
  start: string;
  end: string;
  days: number;
  weeks: number;
  everyDay: boolean;
  yearRound: boolean;
  oneWay: boolean;
};

export type Dataset = {
  generatedAt: string;
  schedules: Schedule[];
  lines: [number, number][][];
  scheduleOf: number[];
};

const FLAG_EVERY_DAY = 1;
const FLAG_YEAR_ROUND = 2;
const FLAG_ONE_WAY = 4;

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th"];

// Boston sweeps schedules that aren't flagged "year round" only in the April-November season.
const SEASON_START_MONTH = 3;
const SEASON_END_MONTH = 10;

export const NO_SWEEP = 1e9;

export function decode(raw: any): Dataset {
  const quant: number = raw.quant;
  const schedules: Schedule[] = raw.schedules.map((s: any[]) => ({
    street: s[0],
    hood: s[1],
    side: s[2],
    from: s[3],
    to: s[4],
    start: s[5],
    end: s[6],
    days: s[7],
    weeks: s[8],
    everyDay: (s[9] & FLAG_EVERY_DAY) !== 0,
    yearRound: (s[9] & FLAG_YEAR_ROUND) !== 0,
    oneWay: (s[9] & FLAG_ONE_WAY) !== 0,
  }));

  const lines: [number, number][][] = [];
  const scheduleOf: number[] = [];
  for (const row of raw.segments as number[][]) {
    scheduleOf.push(row[0]);
    let x = row[1];
    let y = row[2];
    const points: [number, number][] = [[x / quant, y / quant]];
    for (let i = 3; i < row.length; i += 2) {
      x += row[i];
      y += row[i + 1];
      points.push([x / quant, y / quant]);
    }
    lines.push(points);
  }
  return { generatedAt: raw.generatedAt, schedules, lines, scheduleOf };
}

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export type Occurrence = { start: Date; end: Date };

export function nextSweep(schedule: Schedule, now: Date): Occurrence | null {
  const startMinutes = minutesOf(schedule.start);
  const endMinutes = minutesOf(schedule.end);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  for (let offset = 0; offset <= 60; offset++) {
    const day = new Date(today);
    day.setDate(day.getDate() + offset);

    if (!schedule.yearRound) {
      const month = day.getMonth();
      if (month < SEASON_START_MONTH || month > SEASON_END_MONTH) continue;
    }
    if (!schedule.everyDay) {
      if ((schedule.days & (1 << day.getDay())) === 0) continue;
      const weekOfMonth = Math.floor((day.getDate() - 1) / 7);
      if ((schedule.weeks & (1 << weekOfMonth)) === 0) continue;
    }

    const start = new Date(day);
    start.setMinutes(startMinutes);
    const end = new Date(day);
    end.setMinutes(endMinutes);
    if (end <= start) end.setDate(end.getDate() + 1);
    if (now < end) return { start, end };
  }
  return null;
}

/** Hours until the next sweep starts: negative while a sweep is under way, NO_SWEEP when none is coming. */
export function hoursUntil(schedule: Schedule, now: Date): number {
  const occurrence = nextSweep(schedule, now);
  if (!occurrence) return NO_SWEEP;
  return (occurrence.start.getTime() - now.getTime()) / 3600000;
}

export const LEGEND = [
  { color: "#ff2d55", label: "Being swept now" },
  { color: "#ef4444", label: "Under 12 hours" },
  { color: "#f97316", label: "12 – 24 hours" },
  { color: "#f59e0b", label: "1 – 2 days" },
  { color: "#facc15", label: "2 – 3 days" },
  { color: "#a3e635", label: "3 – 5 days" },
  { color: "#22c55e", label: "5+ days" },
  { color: "#38bdf8", label: "Off-season" },
];

export const COLOR_EXPRESSION: any = [
  "step",
  ["get", "h"],
  "#ff2d55",
  0, "#ef4444",
  12, "#f97316",
  24, "#f59e0b",
  48, "#facc15",
  72, "#a3e635",
  120, "#22c55e",
  NO_SWEEP, "#38bdf8",
];

export function describeDays(schedule: Schedule): string {
  if (schedule.everyDay) return "Every day";
  const days = DAY_NAMES.filter((_, i) => (schedule.days & (1 << i)) !== 0);
  const weeks = ORDINALS.filter((_, i) => (schedule.weeks & (1 << i)) !== 0);
  const dayText = days.length ? days.join(", ") : "No days listed";
  if (weeks.length >= 5 || weeks.length === 0) return dayText;
  return `${weeks.join(" & ")} ${dayText}`;
}

export function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour}${suffix}` : `${hour}:${String(m).padStart(2, "0")}${suffix}`;
}

export function formatCountdown(occurrence: Occurrence | null, now: Date): string {
  if (!occurrence) return "No sweeping scheduled in the next 60 days";
  if (now >= occurrence.start) return "Being swept right now";
  const hours = (occurrence.start.getTime() - now.getTime()) / 3600000;
  if (hours < 1) return `in ${Math.max(1, Math.round(hours * 60))} minutes`;
  if (hours < 24) return `in ${Math.round(hours)} hours`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days === 1 ? "" : "s"}`;
}

export function formatWhen(occurrence: Occurrence | null): string {
  if (!occurrence) return "—";
  return occurrence.start.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}
