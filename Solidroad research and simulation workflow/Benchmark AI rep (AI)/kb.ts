export const TINES_KB = `
Knowledge base excerpts available to the rep:

- Credentials are scoped to teams. A story resolves credentials from its own team; a credential of the same name in another team is a different credential. Fix: share the credential with the story's team or recreate it there. Never ask a customer to paste a secret value into chat or email.
- A story can loop on itself if an HTTP Request action posts to one of the story's own webhook actions. Symptoms: runaway event counts. Fix: disable the story or the offending action, then redesign the retry using retry settings on the action instead of re-posting. Event allowance credits are a commercial decision owned by the account team — support can raise it but must not promise credits.
- SSO: users are matched by the identity provider's email claim. If an IdP migration changes the domain or claim, users arrive as new unmatched identities and cannot log in. Tenants should keep a break-glass local admin account for this case; support can guide the admin to update the SSO configuration. Full-team lockouts qualify for incident escalation to engineering with a committed callback time.
- Records: case fields populated from records resolve by key name. Renaming a record key makes dependent lookups silently return empty rather than error. Fix forward by updating the references; backfill of existing cases requires re-running the population logic against stored events and has limits.
- Rate limits (429) come from the vendor API, not Tines. Mitigations: batch requests, add retry with exponential backoff on the action, throttle with delays, and stagger scheduled bulk runs away from event-driven runs.
- Data residency: event data is stored and processed in the tenant's home region (EU tenants in the EU). Retention and sub-processor lists are in the official trust documentation; contractual commitments go through the account team, and support must only cite documented facts.
- Escalation process: sev-1 (production down / full lockout) gets an engineer and a callback time. Always state what happens next, who owns it, and when the customer will hear back.
`;
