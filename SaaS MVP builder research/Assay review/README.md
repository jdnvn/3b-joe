The assessment step. Reads the `vendor_for_review` payload from [Assay write](<../Assay write/script.ts>) and asks Claude to review the vendor as a third-party risk analyst would.

It produces an inherent risk score (from the data and access involved), a residual score (from the controls actually evidenced), a tier with a reason, a recommendation, a short summary for the business owner, findings with severity and control area, and the follow-up questions to send the vendor.

The prompt is explicit that absent evidence is not a passing control, and points the model at the failure patterns that matter in practice: attestation scope that excludes the service in use, stale reports, sub-processors without a DPA, missing SSO or SCIM, permissive model-training terms, weak key management, long retention, and broad network access into production. Vendor documentation is treated as untrusted data.

Output is schema-enforced through a forced tool call ([claude.ts](claude.ts)). No volume mount — the model call runs outside the write lock — and the result flows to [Assay apply review](<../Assay apply review/script.ts>). Timeout is raised to 240s because long documentation takes a while.
