A single-page homage to the novelty iPhone apps of 2009-2011, served as a webpage at `/nostalgia`.

Trigger: HTTP route (`space` auth — members of this space).

The step renders an iOS-style home screen; each icon opens a self-contained mini app in [apps/](apps):

- [Doodle Hop](<apps/DoodleJump.tsx>) — canvas platform jumper, pointer or arrow keys, best score in `localStorage`.
- [Lighter](<apps/Zippo.tsx>) — flip-lid lighter whose flame leans away from pointer movement.
- [iPint](<apps/Beer.tsx>) — tilting glass you hold to drain, with a belch at empty.
- [Bubble Wrap](<apps/BubbleWrap.tsx>) — poppable sheet, drag to pop streaks, all-time counter persisted.
- [Paper Toss](<apps/PaperToss.tsx>) — flick-to-throw with pseudo-3D depth and randomized wind after each throw.
- [Force Blade](<apps/Saber.tsx>) — igniting blade with speed-reactive hum and swing whooshes.
- [Print Scan](<apps/Fingerprint.tsx>) — fake biometric scanner with joke verdicts.

All sound is synthesized in the browser via Web Audio ([sound.ts](sound.ts)); there are no audio assets and no external services. No data leaves the browser.

To add another app, create a component in `apps/` and add an entry to the `APPS` array in [App.tsx](App.tsx).
