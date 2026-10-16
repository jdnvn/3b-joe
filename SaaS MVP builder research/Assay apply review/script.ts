import { Database } from "bun:sqlite";
import { ASSAY_SCHEMA } from "./schema";

const raw = await Bun.stdin.text();
if (!raw.trim()) process.exit(0);

const { vendor_id, review } = JSON.parse(raw) as {
  vendor_id: string;
  review: {
    inherent_risk: number; residual_risk: number; tier: string; tier_reason: string;
    recommendation: string; summary: string;
    findings: Array<{ severity: string; title: string; detail: string; control: string }>;
    questions: string[];
  };
};

const db = new Database("/storage/assay/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(ASSAY_SCHEMA);

const now = new Date().toISOString();
const changed = db
  .prepare(
    `UPDATE vendors SET inherent_risk=?, residual_risk=?, tier=?, ai_summary=?, ai_findings=?, ai_questions=?, reviewed_at=?
     WHERE id=? AND stage IN ('intake','reviewing')`,
  )
  .run(
    review.inherent_risk, review.residual_risk, `${review.tier} — ${review.tier_reason}`,
    review.summary, JSON.stringify(review.findings), JSON.stringify(review.questions), now, vendor_id,
  );

if (changed.changes === 0) {
  console.error(`Vendor ${vendor_id} left the review stage before the assessment finished; assessment discarded.`);
  process.exit(0);
}

const worst = ["Critical", "High", "Medium", "Low"].find((s) => review.findings.some((f) => f.severity === s)) ?? "none";
db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)").run(
  now, "assay.ai", "vendor.reviewed", "vendor", vendor_id,
  `${review.tier} · inherent ${review.inherent_risk} → residual ${review.residual_risk} · worst finding ${worst} · recommends ${review.recommendation}`,
);

console.log(JSON.stringify({ vendor_id, residual_risk: review.residual_risk, recommendation: review.recommendation, findings: review.findings.length }));
