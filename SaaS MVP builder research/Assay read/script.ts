import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { readRequest, respond } from "./http";

const DB_PATH = "/storage/assay/db.sqlite";
const req = await readRequest();

if (!existsSync(DB_PATH)) {
  respond(200, { initialised: false, vendors: [], audit: [], stats: null });
  process.exit(0);
}

const db = new Database(DB_PATH, { readonly: true });

const SEVERITIES = ["Critical", "High", "Medium", "Low"];

const normaliseFinding = (f: any) => {
  if (typeof f !== "string") return f;
  const match = f.match(/\(([A-Za-z]+)[^)]*\)\s*$/);
  const severity = SEVERITIES.find((s) => s.toLowerCase() === (match?.[1] ?? "").toLowerCase()) ?? "Medium";
  const title = match ? f.slice(0, match.index).trim() : f;
  return { severity, title, detail: "", control: "" };
};

const vendors = (db.query("SELECT * FROM vendors ORDER BY created_at DESC").all() as any[]).map((v) => ({
  ...v,
  touches_pii: !!v.touches_pii,
  touches_prod: !!v.touches_prod,
  sso: !!v.sso,
  scim: !!v.scim,
  data_classes: JSON.parse(v.data_classes),
  ai_findings: v.ai_findings ? JSON.parse(v.ai_findings).map(normaliseFinding) : [],
  ai_questions: v.ai_questions ? JSON.parse(v.ai_questions) : [],
}));

const audit = db.query("SELECT * FROM audit ORDER BY id DESC LIMIT 200").all();

const now = Date.now();
const open = vendors.filter((v) => v.stage === "intake" || v.stage === "reviewing" || v.stage === "questions");
const approved = vendors.filter((v) => v.stage === "approved");
const turnaround = vendors
  .filter((v) => v.reviewed_at)
  .map((v) => (Date.parse(v.reviewed_at) - Date.parse(v.created_at)) / 86400_000)
  .sort((a, b) => a - b);

const stats = {
  in_flight: open.length,
  awaiting_ai: vendors.filter((v) => v.stage === "reviewing" && v.residual_risk === null).length,
  approved: approved.length,
  rejected: vendors.filter((v) => v.stage === "rejected").length,
  reviews_due: approved.filter((v) => v.next_review && Date.parse(v.next_review) - now < 30 * 86400_000).length,
  overdue: approved.filter((v) => v.next_review && Date.parse(v.next_review) < now).length,
  portfolio_spend: approved.reduce((sum, v) => sum + (v.annual_cost ?? 0), 0),
  pii_processors: approved.filter((v) => v.touches_pii).length,
  no_scim: approved.filter((v) => !v.scim).length,
  median_days_to_decision: turnaround.length ? Math.round(turnaround[Math.floor(turnaround.length / 2)] * 10) / 10 : null,
};

respond(200, { initialised: true, generated_at: new Date().toISOString(), viewer: req.actor, stats, vendors, audit });
