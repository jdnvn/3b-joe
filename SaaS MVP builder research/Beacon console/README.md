The operator console, served at `/beacon` — where incidents are declared and updates published.

- **Live** — open incidents with their timeline and a publish box. Component status can be set directly from the sidebar, which shows 90-day uptime, average latency, and whether the component is checked automatically or reported by hand.
- **Declare** — title, impact, affected components, and the first update.
- **History & audit** — resolved incidents with full timelines, plus the audit trail including anything the automated monitor did.

Both the declare form and each open incident include the drafter: type rough notes ("cert rollover on idp-2 broke token validation, rolling back, ~20 min") and [`/beacon/draft`](<../Beacon draft update/script.ts>) returns publishable copy plus the list of internal details it held back, so you can check the omission before publishing. Nothing is published until you press the button.

Reads [`/beacon/data`](<../Beacon read/script.ts>) on a 20-second loop; writes go to [`/beacon/update`](<../Beacon write/script.ts>). Source in [App.tsx](App.tsx).
