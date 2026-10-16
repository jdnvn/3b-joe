Writes the assessment from [Assay review](<../Assay review/script.ts>) onto the vendor record and logs a one-line summary — tier, inherent → residual risk, worst finding severity, recommendation — to the audit trail.

Guarded on the vendor still being in `intake` or `reviewing`: if a reviewer already decided while the assessment was running, the result is discarded rather than overwriting the decision.

Exclusive writer on the `assay` volume.
