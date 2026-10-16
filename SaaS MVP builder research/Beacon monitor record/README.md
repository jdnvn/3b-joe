Writes the check results from [Beacon monitor check](<../Beacon monitor check/script.ts>) and decides whether they mean an incident.

After three consecutive failures for a component with no incident already open, it declares one itself: `major` impact, a first update explaining that automated checks are failing and when the next update will come, and the component set to major outage. When checks pass again while an incident is still open, it moves the component to `degraded` and notes that it is recovering — it never closes an incident, because sign-off and the customer-facing all-clear belong to a human in the [console](<../Beacon console/App.tsx>).

Exclusive writer on the `beacon` volume. The failure threshold is the `FAILURES_TO_OPEN` constant at the top of [script.ts](script.ts).
