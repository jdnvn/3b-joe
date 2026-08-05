Streams a single email attachment for download.

**Trigger:** HTTP GET `/inbox-attachment?id=<attachmentId>` (authenticated to tenant members, matching the [Inbox UI](<../Inbox UI/App.tsx>)).

Reads the `attachments` table from the shared SQLite mailbox (mounted read-only at `/storage/mailbox`) and returns the stored bytes with the original filename and content type, as a `Content-Disposition: attachment` download. Attachment rows are written by [Receive email](<../Receive email/script.ts>) and [Sync Gmail](<../Sync Gmail/script.ts>); the metadata list comes from [Inbox API](<../Inbox API/script.ts>).
