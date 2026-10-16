Webpage step serving "Vantablack", a SkyView-style AR night-sky viewer at `/sky`.

- Real star catalog (mag ≤ 5.2) and all 88 constellation line figures, downloaded
  at build time by [prepare-data.ts](prepare-data.ts) from the open d3-celestial
  data set and baked into the bundle as `skydata.json`.
- Positions computed client-side from the viewer's geolocation (falls back to
  New York) and the current sidereal time.
- "Point at sky" toggles device-orientation AR mode on phones; otherwise drag to
  look around, scroll/pinch to zoom, tap bright stars to identify them.

AR mode fuses the gyro with the compass (slow offset correction) so tilting the
phone doesn't yank the view; a sideways drag in AR mode manually calibrates the
heading. Constellation display cycles focus (only the one you point at) / all /
off, and FIND draws a guidance arrow to a chosen target (e.g. the Big Dipper).
