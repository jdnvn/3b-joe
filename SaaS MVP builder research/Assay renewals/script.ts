import { Database } from "bun:sqlite";
import { ASSAY_SCHEMA } from "./schema";

const db = new Database("/storage/assay/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(ASSAY_SCHEMA);

const now = new Date();
const nowIso = now.toISOString();
const audit = db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)");

const horizon = new Date(now.getTime() + 30 * 86400_000).toISOString();
const due = db
  .query("SELECT id,name,owner,tier,residual_risk,next_review,annual_cost FROM vendors WHERE stage='approved' AND next_review IS NOT NULL AND next_review <= ?")
  .all(horizon) as any[];

const stalled = db
  .query("SELECT id,name,owner,requested_by,stage,created_at FROM vendors WHERE stage IN ('reviewing','questions') AND created_at <= ?")
  .all(new Date(now.getTime() - 7 * 86400_000).toISOString()) as any[];

for (const v of due) {
  const overdue = Date.parse(v.next_review) < now.getTime();
  audit.run(nowIso, "assay.renewals", overdue ? "vendor.review_overdue" : "vendor.review_due", "vendor", v.id, `${v.name} · ${v.tier ?? "untiered"} · due ${v.next_review.slice(0, 10)}`);
}
for (const v of stalled) {
  audit.run(nowIso, "assay.renewals", "vendor.review_stalled", "vendor", v.id, `${v.name} has sat in ${v.stage} since ${v.created_at.slice(0, 10)}`);
}

console.log(
  JSON.stringify({
    swept_at: nowIso,
    reassessments: due.map((v) => ({
      vendor_id: v.id, vendor: v.name, notify: v.owner, tier: v.tier, residual_risk: v.residual_risk,
      due: v.next_review, overdue: Date.parse(v.next_review) < now.getTime(), annual_cost: v.annual_cost,
    })),
    stalled_reviews: stalled.map((v) => ({ vendor_id: v.id, vendor: v.name, stage: v.stage, notify: v.owner, requested_by: v.requested_by, waiting_since: v.created_at })),
  }),
);
