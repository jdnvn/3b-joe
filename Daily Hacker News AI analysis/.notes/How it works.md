---
color: blue
position: 0
---

**Two chains:**

**Daily cron chain** (runs at 9 AM UTC):
Screenshot HN → Analyze Trends
- Screenshots HN homepage, saves to workflow_storage
- Claude analyzes the image for tech trends
- Writes markdown notes to workflow_storage/notes/

**On-demand UI chain** (visit /notes):
Read Notes → Browse Notes
- Reads all markdown files from storage
- Renders a browsable React UI
