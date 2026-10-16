Scheduled every 15 minutes (`*/15 * * * *`). This is what makes access genuinely just-in-time.

Three jobs:

- Expires every approved grant whose window has passed and emits a revocation task per grant — user, system, level, and the system owner to notify.
- Nudges requests that have sat pending for more than eight hours, so nothing waits on a forgotten approver.
- Reports grants expiring within the hour, for a heads-up before access disappears mid-task.

Output is a JSON summary of those three lists. Link a notification step downstream to deliver the revocation tasks and reminders to Slack, email, or your identity provider's API — the sweep deliberately stops at "here is what needs doing" so the delivery mechanism is yours.

Every expiry is written to the audit trail. Exclusive writer on the `gatekeeper` volume. Schedules only fire on the published version, so test this on a draft by running it by hand.
