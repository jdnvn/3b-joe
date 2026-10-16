The only step that mutates Beacon state. `POST /beacon/update`, contract in [api.json](api.json).

Three actions:

- `declare` — creates an incident, posts its first update, and sets the affected components to the status implied by the impact (`minor` → degraded, `major` → partial outage, `critical` → major outage).
- `update` — appends an update and moves the incident's status. Resolving stamps `resolved_at` and returns every affected component to operational.
- `set_component` — sets a component's status directly, for maintenance windows or manual reports.

Updates must be at least 20 characters, because customers read them. Every action is attributed to the authenticated caller and written to the audit trail.

Exclusive writer on the `beacon` volume. Schema in [schema.ts](schema.ts).
