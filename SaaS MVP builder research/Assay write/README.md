The only step that mutates Assay state. `POST /assay/submit`, contract in [api.json](api.json).

Three actions:

- `submit` — requires a name, at least one data class, and at least 60 characters of security documentation (an assessment with nothing to read is theatre). Creates the vendor in the `reviewing` stage and returns `vendor_for_review`, which flows to [Assay review](<../Assay review/script.ts>).
- `decide` — `approve` sets the stage and diaries the next review (12 months by default), `reject` closes it, `questions` parks it with the vendor while they answer.
- `accept_risk` — records that a named finding was consciously accepted, in the audit trail, with the accepting reviewer's identity.

Exclusive writer on the `assay` volume, no network calls inside the lock. Schema in [schema.ts](schema.ts).
