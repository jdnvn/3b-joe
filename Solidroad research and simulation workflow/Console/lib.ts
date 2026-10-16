export type Criterion = { id: string; name: string; weight: number; description: string };

export type Scenario = {
  id: string;
  title: string;
  channel: string;
  difficulty: string;
  language: string;
  persona: { name: string; role: string; company: string; mood: string; style: string };
  situation: string;
  goal: string;
  rubric: Criterion[];
};

export type RunSummary = {
  id: string;
  scenarioId: string;
  participant: { type: "human" | "ai"; name: string };
  createdAt: string;
  overall: number;
  criteria: { id: string; score: number }[];
};

export type ScoredCriterion = {
  id: string;
  name: string;
  weight: number;
  score: number;
  evidence: string[];
  coaching: string;
};

export type RunDetail = {
  id: string;
  scenarioId: string;
  participant: { type: "human" | "ai"; name: string };
  createdAt: string;
  overall: number;
  transcript: { role: "customer" | "rep"; text: string }[];
  score: { criteria: ScoredCriterion[]; summary: string; headlineCoachingPoint: string };
};

export type Library = { scenarios: Scenario[]; runs: RunSummary[] };

const branch = new URLSearchParams(window.location.search).get("branch");

export function apiUrl(path: string, params: Record<string, string> = {}): string {
  const url = new URL(`/solidroad/api/${path}`, window.location.origin);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (branch) url.searchParams.set("branch", branch);
  return url.toString();
}

export function withBranch(path: string): string {
  return branch ? `${path}${path.includes("?") ? "&" : "?"}branch=${branch}` : path;
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) throw new Error(`${res.status} from ${url}`);
  return res.json();
}

export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export function scoreColor(score: number): string {
  if (score >= 85) return "text-mint";
  if (score >= 70) return "text-gold";
  return "text-signal";
}

export function repName(): string {
  return localStorage.getItem("solidroad-rep-name") ?? "";
}

export function setRepName(name: string): void {
  localStorage.setItem("solidroad-rep-name", name);
}
