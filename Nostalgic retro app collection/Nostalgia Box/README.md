A single-page homage to the novelty iPhone apps of 2009-2011, served as a webpage at `/nostalgia`.

Trigger: HTTP route, `route_auth = "public"` — once published, anyone with the link can load it. Draft branches stay space-private.

The step renders an iOS-style home screen; each icon opens a self-contained mini app in [apps/](apps). Every app reads the phone's real sensors and degrades to pointer and keyboard controls when there are none.

**Sensor layer**

- [motion.ts](motion.ts) — one shared accelerometer/gyroscope store. It handles iOS's `DeviceMotionEvent.requestPermission()` gesture requirement, corrects axes for screen rotation, high-passes gravity out of acceleration to recover linear motion, derives shake/jolt/energy, and exposes both a live mutating `motion` object for `requestAnimationFrame` loops and a throttled `useMotion()` hook for render-driven UI. `haptic()` wraps the Vibration API, which is Android-only — iOS Safari has never shipped it.
- [breath.ts](breath.ts) — optional microphone capture reporting low-frequency energy, so you can genuinely blow out the lighter.
- [ui.tsx](ui.tsx) — the one-tap permission gate, the motion status chip, and `Hint`, which shows different instructions depending on whether sensors are actually delivering readings.

**The apps**

- [Doodle Hop](<apps/DoodleJump.tsx>) — canvas platform jumper steered by tilt, with pointer and arrow-key fallback; shake to restart after a splat.
- [Lighter](<apps/Zippo.tsx>) — flick your wrist to snap the lid open and spark it; the flame leans with tilt and sideways acceleration, and the mic option lets you blow it out.
- [iPint](<apps/Beer.tsx>) — tip the phone toward your face to drink; the beer counter-rotates to stay level with the room and sloshes with lateral acceleration. Shake an empty glass to refill.
- [Bubble Wrap](<apps/BubbleWrap.tsx>) — pop force comes from touch contact size or pointer pressure and drives both the pop sound and the buzz length; shake for a fresh sheet.
- [Paper Toss](<apps/PaperToss.tsx>) — lean to aim, then throw the phone forward to launch; swipe still works. Randomized wind after every throw.
- [Force Blade](<apps/Saber.tsx>) — gyroscope rotation rate drives hum pitch and swing whooshes; a sharp jolt reads as a clash.
- [Print Scan](<apps/Fingerprint.tsx>) — contact area sets the scan speed and the read aborts if the phone moves; joke verdicts.

All sound is synthesized in the browser via Web Audio ([sound.ts](sound.ts)); there are no audio assets and no external services. Sensor and microphone data never leave the tab.

Motion and microphone access both require HTTPS and a user gesture. To add another app, create a component in `apps/` and add an entry to the `APPS` array in [App.tsx](App.tsx).
