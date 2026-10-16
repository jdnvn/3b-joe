import { Database } from "bun:sqlite";
import { readRequest, respond, fail } from "./http";
import { ASSAY_SCHEMA } from "./schema";

const req = await readRequest();
if (req.method !== "POST") fail(405, "Use POST");

const body = (() => {
  try {
    return req.json<Record<string, any>>();
  } catch {
    return fail(400, "Body must be JSON");
  }
})();

const db = new Database("/storage/assay/db.sqlite", { create: true });
db.exec("PRAGMA journal_mode = DELETE");
db.exec(ASSAY_SCHEMA);

const now = new Date().toISOString();
const audit = (actor: string, action: string, id: string, detail: string) =>
  db.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)").run(now, actor, action, "vendor", id, detail);

const action = String(body.action ?? "submit");

if (action === "submit") {
  const name = String(body.name ?? "").trim();
  const evidence = String(body.evidence_text ?? "").trim();
  const dataClasses: string[] = Array.isArray(body.data_classes) ? body.data_classes.map(String) : [];

  if (name.length < 2) fail(400, "Vendor name is required");
  if (!dataClasses.length) fail(400, "Select at least one data class the vendor will handle");
  if (evidence.length < 60) fail(400, "Paste the vendor's security documentation (at least 60 characters) so the review has something to read");

  const id = `ven_${Date.now().toString(36)}${Math.floor(Math.random() * 1e3).toString(36)}`;
  db.prepare(
    `INSERT INTO vendors (id,name,url,category,owner,requested_by,data_classes,touches_pii,touches_prod,sso,scim,annual_cost,evidence_text,stage,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'reviewing',?)`,
  ).run(
    id, name, body.url ? String(body.url) : null, String(body.category ?? "Other"),
    String(body.owner ?? req.actor), req.actor, JSON.stringify(dataClasses),
    body.touches_pii ? 1 : 0, body.touches_prod ? 1 : 0, body.sso ? 1 : 0, body.scim ? 1 : 0,
    Number(body.annual_cost) || null, evidence, now,
  );
  audit(req.actor, "vendor.submitted", id, `${name} (${String(body.category ?? "Other")})`);

  respond(201, {
    ok: true,
    reviewing: true,
    vendor: { id, name, stage: "reviewing" },
    vendor_for_review: {
      id, name, url: body.url ?? null, category: String(body.category ?? "Other"),
      data_classes: dataClasses,
      touches_customer_pii: !!body.touches_pii,
      connects_to_production: !!body.touches_prod,
      sso_available: !!body.sso,
      scim_available: !!body.scim,
      annual_cost_usd: Number(body.annual_cost) || null,
      security_documentation: evidence,
    },
  });
  process.exit(0);
}

if (action === "decide") {
  const id = String(body.vendor_id ?? "");
  const decision = String(body.decision ?? "");
  const vendor = db.query("SELECT * FROM vendors WHERE id = ?").get(id) as any;
  if (!vendor) fail(404, "Unknown vendor");
  if (!["approve", "reject", "questions"].includes(decision)) fail(400, "decision must be approve, reject, or questions");

  const note = String(body.note ?? "").trim() || null;

  if (decision === "questions") {
    db.prepare("UPDATE vendors SET stage='questions', decision_note=? WHERE id=?").run(note, id);
    audit(req.actor, "vendor.questions_sent", id, note ?? `${(vendor.ai_questions ? JSON.parse(vendor.ai_questions).length : 0)} follow-up questions issued`);
    respond(200, { ok: true, vendor: { id, stage: "questions" } });
    process.exit(0);
  }

  const stage = decision === "approve" ? "approved" : "rejected";
  const months = Number(body.review_in_months ?? 12);
  const nextReview = decision === "approve" ? new Date(Date.now() + months * 30.44 * 86400_000).toISOString() : null;
  db.prepare("UPDATE vendors SET stage=?, decision_note=?, decided_by=?, reviewed_at=COALESCE(reviewed_at,?), next_review=? WHERE id=?")
    .run(stage, note, req.actor, now, nextReview, id);
  audit(req.actor, `vendor.${stage}`, id, `${note ?? "No note"}${nextReview ? ` · next review ${nextReview.slice(0, 10)}` : ""}`);
  respond(200, { ok: true, vendor: { id, stage, next_review: nextReview } });
  process.exit(0);
}

if (action === "accept_risk") {
  const id = String(body.vendor_id ?? "");
  const finding = String(body.finding ?? "").trim();
  const vendor = db.query("SELECT id FROM vendors WHERE id = ?").get(id) as any;
  if (!vendor) fail(404, "Unknown vendor");
  if (!finding) fail(400, "finding is required");
  audit(req.actor, "vendor.risk_accepted", id, finding);
  respond(200, { ok: true });
  process.exit(0);
}

fail(400, "action must be submit, decide, or accept_risk");
