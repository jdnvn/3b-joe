Read-only API for Assay at `GET /assay/data`, contract in [api.json](api.json).

Returns every vendor with its findings and drafted questions parsed, plus programme statistics: how many are in flight, how many are still waiting on the assessment, approved and rejected counts, reviews due in the next 30 days, how many are overdue, annualised portfolio spend, how many approved vendors process customer PII, how many lack SCIM, and the median days from submission to decision.

Findings are normalised on the way out: older records stored a plain string per finding, newer ones store `{severity, title, detail, control}`. The reader converts the former into the latter so the UI only handles one shape.

Read-only mount on the `assay` volume; returns `initialised: false` if the database has not been created yet.
