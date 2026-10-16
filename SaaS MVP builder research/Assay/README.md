The Assay reviewer console, served at `/assay` — third-party security review, replacing a vendor-risk module.

Three views:

- **Pipeline** — vendors grouped by stage down the left, the selected vendor's full assessment on the right: inherent versus residual risk, tier, data handled, SSO/SCIM/production posture, findings by severity with an accept-risk button, the questions drafted for the vendor, the raw evidence the model read, and the decision controls.
- **New vendor** — the intake form the business fills in. Paste whatever documentation exists; the assessment runs from that text.
- **Portfolio** — approved vendors with tier, residual risk, annual spend, and next review date, with overdue reviews called out, alongside the audit trail.

Reads [`/assay/data`](<../Assay read/script.ts>) on a 20-second loop; decisions post to [`/assay/submit`](<../Assay write/script.ts>). Source in [App.tsx](App.tsx).
