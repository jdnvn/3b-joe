import { Database } from "bun:sqlite";
import { GATEKEEPER_SCHEMA, ASSAY_SCHEMA, BEACON_SCHEMA } from "./schema";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const daysAgo = (d: number) => hoursAgo(d * 24);
const daysAhead = (d: number) => hoursAgo(-d * 24);

const reset = (process.env.SEED_MODE ?? "reset") === "reset";

function open(path: string, schema: string) {
  const db = new Database(path, { create: true });
  db.exec("PRAGMA journal_mode = DELETE");
  db.exec(schema);
  return db;
}

const gk = open("/storage/gatekeeper/db.sqlite", GATEKEEPER_SCHEMA);
if (reset) gk.exec("DELETE FROM systems; DELETE FROM requests; DELETE FROM audit;");

const systems = [
  ["sys_aws_prod", "AWS — Production", "Cloud", "critical", "cloud-platform@example.com", ["ReadOnly", "PowerUser", "AdministratorAccess"], 8],
  ["sys_aws_stage", "AWS — Staging", "Cloud", "medium", "cloud-platform@example.com", ["ReadOnly", "PowerUser", "AdministratorAccess"], 72],
  ["sys_snowflake", "Snowflake — Customer warehouse", "Data", "critical", "data-eng@example.com", ["ANALYST", "PII_READER", "SYSADMIN"], 12],
  ["sys_okta", "Okta — Admin console", "Identity", "critical", "itsec@example.com", ["Report viewer", "Help desk admin", "Super admin"], 4],
  ["sys_github", "GitHub — Org owner", "Engineering", "high", "eng-productivity@example.com", ["Member", "Maintainer", "Owner"], 24],
  ["sys_stripe", "Stripe — Live dashboard", "Finance", "critical", "finops@example.com", ["Viewer", "Support", "Administrator"], 8],
  ["sys_crowdstrike", "CrowdStrike Falcon", "Security", "high", "soc@example.com", ["Analyst", "Falcon Investigator", "Falcon Administrator"], 12],
  ["sys_salesforce", "Salesforce — Production", "GTM", "high", "biz-apps@example.com", ["Standard User", "Sales Ops", "System Administrator"], 24],
];
const insSystem = gk.prepare(
  "INSERT OR REPLACE INTO systems (id,name,category,criticality,owner,levels,max_hours) VALUES (?,?,?,?,?,?,?)",
);
for (const [id, name, category, criticality, owner, levels, maxHours] of systems) {
  insSystem.run(id as string, name as string, category as string, criticality as string, owner as string, JSON.stringify(levels), maxHours as number);
}

const insRequest = gk.prepare(`INSERT OR REPLACE INTO requests
  (id,requester,system_id,level,duration_hours,justification,ticket,status,risk_score,risk_band,risk_findings,recommended_hours,ai_summary,created_at,decided_at,decided_by,decision_note,expires_at)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

type Seeded = {
  id: string; requester: string; system: string; level: string; hours: number; why: string; ticket: string | null;
  status: string; score: number; band: string; findings: string[]; rec: number; summary: string;
  createdAgoH: number; decidedAgoH?: number; by?: string; note?: string; expiresInH?: number;
};

const requests: Seeded[] = [
  {
    id: "req_1041", requester: "dana.okafor@example.com", system: "sys_aws_prod", level: "AdministratorAccess", hours: 8,
    why: "Need to rotate the KMS key used by the payments service after the vendor advisory. Change window is tonight.",
    ticket: "CHG-8841", status: "pending", score: 82, band: "high",
    findings: ["Administrator access to a critical production account", "Requested duration exceeds the 4h norm for this level", "Change ticket CHG-8841 referenced but not yet approved"],
    rec: 4, summary: "Legitimate change work, but the level and duration both exceed policy for a critical cloud account. Approve at 4 hours and require the change ticket to be approved first.",
    createdAgoH: 2,
  },
  {
    id: "req_1040", requester: "marco.silva@example.com", system: "sys_snowflake", level: "PII_READER", hours: 12,
    why: "Investigating the duplicate-billing report from support. Need to join customer records to invoices.",
    ticket: "SUP-20194", status: "pending", score: 64, band: "medium",
    findings: ["Grants read access to customer PII", "Requester has no prior grant on this role", "Justification is specific and ticket-linked"],
    rec: 8, summary: "Reasonable support investigation touching PII. Recommend approval at 8 hours with query logging reviewed afterwards.",
    createdAgoH: 6,
  },
  {
    id: "req_1039", requester: "priya.raman@example.com", system: "sys_okta", level: "Super admin", hours: 24,
    why: "need it for onboarding stuff",
    ticket: null, status: "pending", score: 95, band: "critical",
    findings: ["Super admin on the identity provider — highest blast radius in the estate", "Vague justification with no ticket reference", "24h standing access requested against a 4h maximum"],
    rec: 0, summary: "Deny as submitted. Identity-provider super admin needs a named change, an approved ticket, and a short window. Help desk admin covers onboarding tasks.",
    createdAgoH: 9,
  },
  {
    id: "req_1038", requester: "tom.becker@example.com", system: "sys_github", level: "Owner", hours: 4,
    why: "Transferring the archived integrations repo to the partner org, agreed in ARCH-338.",
    ticket: "ARCH-338", status: "approved", score: 48, band: "medium",
    findings: ["Org owner is required for repository transfer", "Short, well-scoped window"],
    rec: 4, summary: "Owner is genuinely required for a transfer and the window is tight. Approve as requested.",
    createdAgoH: 20, decidedAgoH: 19, by: "eng-productivity@example.com", note: "Approved for the transfer window only.", expiresInH: -15,
  },
  {
    id: "req_1037", requester: "aisha.khan@example.com", system: "sys_stripe", level: "Administrator", hours: 8,
    why: "Quarter-end reconciliation requires adding the new payout account.",
    ticket: "FIN-771", status: "approved", score: 71, band: "high",
    findings: ["Administrator on the live payments dashboard", "Financially material change during quarter close"],
    rec: 6, summary: "Approve with a shortened window and require a second finance reviewer on the payout change.",
    createdAgoH: 5, decidedAgoH: 4, by: "finops@example.com", note: "Approved 6h. Paired with L. Chen for the payout change.", expiresInH: 2,
  },
  {
    id: "req_1036", requester: "jonas.weber@example.com", system: "sys_crowdstrike", level: "Falcon Administrator", hours: 72,
    why: "Standing admin so I don't have to re-request during the migration.",
    ticket: null, status: "denied", score: 88, band: "high",
    findings: ["Explicit request for standing access", "72h window on a security control plane", "No change or project ticket"],
    rec: 0, summary: "Deny. Standing admin on the EDR control plane defeats the just-in-time model; re-request per migration window.",
    createdAgoH: 30, decidedAgoH: 29, by: "soc@example.com", note: "Denied — request per window with the migration runbook attached.",
  },
  {
    id: "req_1035", requester: "dana.okafor@example.com", system: "sys_aws_stage", level: "PowerUser", hours: 48,
    why: "Rebuilding the staging cluster for the load test.",
    ticket: "PERF-102", status: "expired", score: 22, band: "low",
    findings: ["Non-production account", "Level matches the task"],
    rec: 48, summary: "Low risk, non-production. Approve as requested.",
    createdAgoH: 96, decidedAgoH: 95, by: "cloud-platform@example.com", note: "Auto-approved by policy (non-prod, low risk).", expiresInH: -47,
  },
  {
    id: "req_1034", requester: "leah.chen@example.com", system: "sys_salesforce", level: "System Administrator", hours: 6,
    why: "Fixing the broken lead-assignment rules blocking the EMEA team.",
    ticket: "BIZ-559", status: "expired", score: 55, band: "medium",
    findings: ["Admin on a high-value GTM system", "Narrow, well-described task"],
    rec: 6, summary: "Approve as requested; revoke automatically at the window end.",
    createdAgoH: 60, decidedAgoH: 59, by: "biz-apps@example.com", note: "Approved.", expiresInH: -53,
  },
];

for (const r of requests) {
  insRequest.run(
    r.id, r.requester, r.system, r.level, r.hours, r.why, r.ticket, r.status,
    r.score, r.band, JSON.stringify(r.findings), r.rec, r.summary,
    hoursAgo(r.createdAgoH),
    r.decidedAgoH === undefined ? null : hoursAgo(r.decidedAgoH),
    r.by ?? null, r.note ?? null,
    r.expiresInH === undefined ? null : hoursAgo(-r.expiresInH),
  );
}

const gkAudit = gk.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)");
for (const r of requests) {
  gkAudit.run(hoursAgo(r.createdAgoH), r.requester, "request.created", "request", r.id, `${r.level} on ${r.system} for ${r.hours}h`);
  gkAudit.run(hoursAgo(r.createdAgoH - 0.05), "gatekeeper.ai", "request.scored", "request", r.id, `${r.band} (${r.score})`);
  if (r.decidedAgoH !== undefined) {
    gkAudit.run(hoursAgo(r.decidedAgoH), r.by!, `request.${r.status === "denied" ? "denied" : "approved"}`, "request", r.id, r.note ?? "");
  }
  if (r.status === "expired") {
    gkAudit.run(hoursAgo(-r.expiresInH!), "gatekeeper.sweep", "grant.expired", "request", r.id, "Access window ended; revocation task emitted");
  }
}
gk.close();

const as = open("/storage/assay/db.sqlite", ASSAY_SCHEMA);
if (reset) as.exec("DELETE FROM vendors; DELETE FROM audit;");

const insVendor = as.prepare(`INSERT OR REPLACE INTO vendors
  (id,name,url,category,owner,requested_by,data_classes,touches_pii,touches_prod,sso,scim,annual_cost,evidence_text,stage,inherent_risk,residual_risk,tier,ai_summary,ai_findings,ai_questions,decision_note,decided_by,created_at,reviewed_at,next_review)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);

const vendors = [
  {
    id: "ven_2031", name: "Rippleform", url: "https://rippleform.io", category: "Marketing", owner: "growth@example.com",
    requested_by: "sam.doyle@example.com", data_classes: ["Contact data", "Marketing preferences"], pii: 1, prod: 0, sso: 1, scim: 0,
    cost: 24000, stage: "reviewing", inherent: 58, residual: null as number | null, tier: null as string | null,
    summary: null as string | null, findings: null as string[] | null, questions: null as string[] | null,
    evidence: "SOC 2 Type II covering Security and Availability, report dated 14 months ago. Data hosted in eu-west-1. Sub-processors: AWS, Twilio, OpenAI. Encryption at rest AES-256, TLS 1.2+ in transit. No customer-managed keys. Annual penetration test by a third party; last report shared under NDA. Access reviews quarterly. No SCIM; SAML SSO available on the Business plan.",
    created: 3, reviewed: null as number | null, next: null as number | null,
  },
  {
    id: "ven_2030", name: "Northlight Analytics", url: "https://northlight.example", category: "Data", owner: "data-eng@example.com",
    requested_by: "marco.silva@example.com", data_classes: ["Product telemetry", "Customer identifiers"], pii: 1, prod: 1, sso: 1, scim: 1,
    cost: 86000, stage: "questions", inherent: 79, residual: 61, tier: "Tier 1 — annual review + pen test evidence",
    summary: "Processes pseudonymised customer identifiers inside our production VPC via a peering connection. Strong control set, but the SOC 2 excludes the ingestion service we would actually use, and their sub-processor list includes a model provider with no DPA on file.",
    findings: [
      "SOC 2 scope excludes the streaming ingestion service in scope for this use case (High)",
      "Sub-processor model provider has no DPA on record (High)",
      "VPC peering into production grants network reachability beyond the documented endpoints (Medium)",
      "Key rotation documented at 24 months against our 12-month standard (Low)",
    ],
    questions: [
      "Can you provide a bridge letter or attestation covering the streaming ingestion service?",
      "Which sub-processors may process customer identifiers, and can you execute our DPA for each?",
      "Will you support PrivateLink instead of VPC peering to limit network reachability?",
      "What is your committed key-rotation interval, and can it be contractually set to 12 months?",
    ],
    evidence: "SOC 2 Type II (Security, Availability, Confidentiality) dated 5 months ago; scope note excludes 'Streaming Ingestion (beta)'. ISO 27001 certified. Data residency us-east-1 with EU option. Sub-processors: AWS, Snowflake, Anthropic, Datadog. Customer-managed keys supported. SCIM and SAML available. Pen test annually, remediation SLA 30 days for critical.",
    created: 11, reviewed: 9, next: 355,
  },
  {
    id: "ven_2029", name: "Handoff HR", url: "https://handoffhr.example", category: "People", owner: "people-ops@example.com",
    requested_by: "priya.raman@example.com", data_classes: ["Employee records", "Compensation", "Government ID"], pii: 1, prod: 0, sso: 1, scim: 1,
    cost: 41000, stage: "approved", inherent: 72, residual: 34, tier: "Tier 2 — annual questionnaire",
    summary: "Handles sensitive employee data including government ID scans. Controls are mature: recent SOC 2 Type II with no exceptions, customer-managed keys, SCIM deprovisioning, and a signed DPA with EU SCCs.",
    findings: [
      "Government ID scans retained for 7 years by default — longer than our retention standard (Medium, accepted with a configured 3-year retention)",
      "Support staff can access tenant data with customer approval only (Low)",
    ],
    questions: ["Confirm retention can be configured to 3 years at tenant level.", "Provide the list of regions where support staff operate."],
    evidence: "SOC 2 Type II, no exceptions, dated 2 months ago. ISO 27001 and ISO 27701. DPA executed with EU SCCs. Customer-managed keys via KMS. SCIM 2.0 with automatic deprovisioning. Annual pen test, summary shared. Retention configurable per tenant.",
    created: 40, reviewed: 33, next: 330,
  },
  {
    id: "ven_2028", name: "QuickClip Screen Recorder", url: "https://quickclip.example", category: "Productivity", owner: "itsec@example.com",
    requested_by: "tom.becker@example.com", data_classes: ["Screen recordings", "Employee identifiers"], pii: 1, prod: 0, sso: 0, scim: 0,
    cost: 9000, stage: "rejected", inherent: 84, residual: 84, tier: "Tier 1 — not approved",
    summary: "A desktop agent with screen-capture and clipboard permissions, no SOC 2, no SSO, and a privacy policy permitting use of customer content for model training. Not acceptable for a managed fleet.",
    findings: [
      "No SOC 2 or ISO certification; no security documentation beyond a marketing page (Critical)",
      "Privacy policy permits use of customer content to train models with no opt-out (Critical)",
      "No SSO, so accounts are password-only and outside our identity lifecycle (High)",
      "Desktop agent requests screen-recording and accessibility permissions on managed laptops (High)",
    ],
    questions: ["Do you have any third-party security attestation in progress?", "Can content be contractually excluded from model training?"],
    evidence: "No attestations found. Privacy policy section 4.2 permits use of 'user content to improve our services and models'. No SSO on any plan. macOS agent requires Screen Recording and Accessibility entitlements.",
    created: 27, reviewed: 25, next: null,
  },
  {
    id: "ven_2027", name: "Ledgerly", url: "https://ledgerly.example", category: "Finance", owner: "finops@example.com",
    requested_by: "aisha.khan@example.com", data_classes: ["Financial records", "Bank details"], pii: 0, prod: 0, sso: 1, scim: 0,
    cost: 58000, stage: "approved", inherent: 66, residual: 38, tier: "Tier 2 — annual questionnaire",
    summary: "Accounting platform touching bank details but not customer PII. Mature attestations and a strong change-management story; SCIM absent, so joiner-mover-leaver stays manual.",
    findings: [
      "No SCIM — deprovisioning is manual and depends on the quarterly access review (Medium)",
      "Payment-initiation feature disabled at our request (Low)",
    ],
    questions: ["Is SCIM on the roadmap with a date we can hold you to?"],
    evidence: "SOC 1 Type II and SOC 2 Type II, both current. PCI DSS SAQ-D on file. SAML SSO with enforced-only option. No SCIM. Quarterly access review export available via API.",
    created: 120, reviewed: 118, next: 20,
  },
  {
    id: "ven_2026", name: "Pagewell Docs", url: "https://pagewell.example", category: "Productivity", owner: "itsec@example.com",
    requested_by: "leah.chen@example.com", data_classes: ["Internal documents"], pii: 0, prod: 0, sso: 1, scim: 1,
    cost: 32000, stage: "approved", inherent: 44, residual: 21, tier: "Tier 3 — biennial attestation check",
    summary: "Internal document collaboration with no customer data. Standard control set, SSO and SCIM in place, low residual risk.",
    findings: ["Public-link sharing enabled by default — disable at tenant level (Low)"],
    questions: ["Can public link sharing be disabled tenant-wide and enforced?"],
    evidence: "SOC 2 Type II current. SAML SSO and SCIM. Data residency EU. Sub-processors: GCP, Cloudflare.",
    created: 200, reviewed: 198, next: -5,
  },
];

for (const v of vendors) {
  insVendor.run(
    v.id, v.name, v.url, v.category, v.owner, v.requested_by, JSON.stringify(v.data_classes),
    v.pii, v.prod, v.sso, v.scim, v.cost, v.evidence, v.stage,
    v.inherent, v.residual, v.tier, v.summary,
    v.findings ? JSON.stringify(v.findings) : null,
    v.questions ? JSON.stringify(v.questions) : null,
    v.stage === "approved" || v.stage === "rejected" ? `Decision recorded by ${v.owner}.` : null,
    v.stage === "approved" || v.stage === "rejected" ? v.owner : null,
    daysAgo(v.created),
    v.reviewed === null ? null : daysAgo(v.reviewed),
    v.next === null ? null : daysAhead(v.next),
  );
}

const asAudit = as.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)");
for (const v of vendors) {
  asAudit.run(daysAgo(v.created), v.requested_by, "vendor.submitted", "vendor", v.id, `${v.name} (${v.category})`);
  if (v.reviewed !== null) {
    asAudit.run(daysAgo(v.reviewed), "assay.ai", "vendor.reviewed", "vendor", v.id, `Residual risk ${v.residual}`);
    asAudit.run(daysAgo(v.reviewed), v.owner, `vendor.${v.stage}`, "vendor", v.id, v.tier ?? "");
  }
}
as.close();

const bc = open("/storage/beacon/db.sqlite", BEACON_SCHEMA);
if (reset) bc.exec("DELETE FROM components; DELETE FROM checks; DELETE FROM incidents; DELETE FROM incident_updates; DELETE FROM audit;");

const components = [
  ["cmp_api", "Public API", "REST and webhook endpoints at api.example.com", "operational", "https://example.com/", 1],
  ["cmp_app", "Web application", "The customer-facing dashboard", "operational", "https://example.com/", 2],
  ["cmp_auth", "Authentication & SSO", "Login, SAML, and token issuance", "degraded", "https://example.com/", 3],
  ["cmp_ingest", "Event ingestion", "Inbound event pipeline and queues", "operational", "https://example.com/", 4],
  ["cmp_reports", "Reporting & exports", "Scheduled reports and CSV exports", "operational", null, 5],
];
const insComponent = bc.prepare("INSERT OR REPLACE INTO components (id,name,description,status,monitor_url,position) VALUES (?,?,?,?,?,?)");
for (const c of components) insComponent.run(c[0] as string, c[1] as string, c[2] as string, c[3] as string, c[4] as string | null, c[5] as number);

const insCheck = bc.prepare("INSERT INTO checks (component_id,at,ok,latency_ms,detail) VALUES (?,?,?,?,?)");
const outages: Record<string, Array<[number, number]>> = {
  cmp_auth: [[0, 3], [37, 38]],
  cmp_api: [[37, 38]],
  cmp_ingest: [[62, 63]],
};
for (const c of components) {
  const id = c[0] as string;
  for (let d = 89; d >= 0; d--) {
    for (let slot = 0; slot < 4; slot++) {
      const hoursBack = d * 24 + (3 - slot) * 6;
      const down = (outages[id] ?? []).some(([from, to]) => d >= from && d <= to);
      const ok = down ? Math.random() > 0.55 : Math.random() > 0.004;
      insCheck.run(id, hoursAgo(hoursBack), ok ? 1 : 0, ok ? 90 + Math.round(Math.random() * (down ? 900 : 160)) : null, ok ? null : "HTTP 503 from upstream");
    }
  }
}

bc.prepare("INSERT OR REPLACE INTO incidents (id,title,status,impact,components,started_at,resolved_at,created_by) VALUES (?,?,?,?,?,?,?,?)")
  .run("inc_014", "Elevated SSO login failures", "identified", "major", JSON.stringify(["cmp_auth"]), hoursAgo(3), null, "soc@example.com");
bc.prepare("INSERT OR REPLACE INTO incidents (id,title,status,impact,components,started_at,resolved_at,created_by) VALUES (?,?,?,?,?,?,?,?)")
  .run("inc_013", "Event ingestion backlog", "resolved", "minor", JSON.stringify(["cmp_ingest"]), daysAgo(63), daysAgo(62.6), "platform@example.com");
bc.prepare("INSERT OR REPLACE INTO incidents (id,title,status,impact,components,started_at,resolved_at,created_by) VALUES (?,?,?,?,?,?,?,?)")
  .run("inc_012", "API and login unavailable in eu-west-1", "resolved", "critical", JSON.stringify(["cmp_api", "cmp_auth"]), daysAgo(38), daysAgo(37.7), "platform@example.com");

const insUpdate = bc.prepare("INSERT INTO incident_updates (incident_id,at,status,body,author) VALUES (?,?,?,?,?)");
const updates: Array<[string, number, string, string, string]> = [
  ["inc_014", 3, "investigating", "We are investigating an elevated rate of failed SSO logins. Users may need to retry sign-in. Sessions already established are unaffected.", "soc@example.com"],
  ["inc_014", 2.2, "identified", "We have identified the cause as token validation errors following a certificate rollover with one identity provider. We are rolling the change back and expect recovery within the hour.", "soc@example.com"],
  ["inc_013", 63, "investigating", "Event ingestion is running behind. Events are being accepted and queued; dashboards may lag.", "platform@example.com"],
  ["inc_013", 62.7, "monitoring", "Queue consumers have been scaled up and the backlog is draining. We are monitoring until the lag returns to normal.", "platform@example.com"],
  ["inc_013", 62.6, "resolved", "The backlog has fully drained and ingestion latency is back to normal. No events were lost.", "platform@example.com"],
  ["inc_012", 38, "investigating", "The API and login are returning errors for customers in eu-west-1. We are investigating.", "platform@example.com"],
  ["inc_012", 37.9, "identified", "A failed load-balancer configuration deploy in eu-west-1 is dropping traffic. We are reverting.", "platform@example.com"],
  ["inc_012", 37.8, "monitoring", "The revert is complete and traffic is recovering. We are monitoring error rates.", "platform@example.com"],
  ["inc_012", 37.7, "resolved", "Error rates have been normal for 30 minutes. The failed deploy has been reverted and the deploy guardrail that allowed it has been tightened. A postmortem will be published within five business days.", "platform@example.com"],
];
for (const [inc, ago, status, body, author] of updates) {
  insUpdate.run(inc, ago < 5 ? hoursAgo(ago) : daysAgo(ago), status, body, author);
}
bc.prepare("INSERT INTO audit (at,actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?,?)")
  .run(hoursAgo(3), "soc@example.com", "incident.declared", "incident", "inc_014", "major — Authentication & SSO");
bc.close();

console.log(JSON.stringify({
  seeded: true,
  gatekeeper: { systems: systems.length, requests: requests.length },
  assay: { vendors: vendors.length },
  beacon: { components: components.length, incidents: 3 },
}));
