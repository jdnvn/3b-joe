Writes the risk assessment from [Gatekeeper risk score](<../Gatekeeper risk score/script.ts>) back onto the request, then logs it to the audit trail.

The update is guarded with `status='pending'`: if an approver decided the request while the model was still thinking, the score is discarded and a note goes to stderr rather than overwriting a decided record.

Exclusive writer on the `gatekeeper` volume, held for the length of a single `UPDATE`.
