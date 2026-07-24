---
color: blue
position: 0
---
**Testing "first output step to complete wins"**

Two output steps are reachable from Receive Request:
- **Handle Request** (200) — behind Pass Valid filter
- **Reject Invalid** (400) — responds directly if invalid

Only one path produces stdout per request (the other short-circuits with empty stdout), so only one output step ever responds.

**Valid POST** → Pass Valid outputs → Handle Request returns 200. Reject Invalid produces nothing.
**Invalid POST** → Reject Invalid returns 400 immediately. Pass Valid produces nothing → Handle Request never runs.

Expects POST with JSON: `{ "name": "...", "email": "...@..." }`
