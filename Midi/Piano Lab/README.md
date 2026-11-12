Serves a single-page browser music studio on the existing space-authenticated `/piano-lab` route. No downstream steps or external services. The interface uses a compact session header, standard track and chord names, plain status messages and a Quick start guide; promotional branding and decorative slogans have been removed.

- `App.tsx`: four-track workspace, editor, keyboard/pads, MIDI device attachment and learn mode, manual audio capture/import, static learning guide.
- `studio.ts`: WebAudio synthesized instruments, lookahead one-bar sequencer, per-track mixing, offline four-bar WAV rendering.
- `globals.css`: hardware-inspired responsive light/dark theme.
- Previous components and synthesis files are retained but unused by the new app.

MIDI requires a browser supporting Web MIDI (Chrome/Edge recommended). Learned pads match device ID, channel and note; channel 10 also routes to drums. Other note-ons route to keys or bass. Identical channel/note messages from keys and pads cannot be distinguished; configure separate hardware MIDI channels if needed. Note audition uses a short envelope; capture records one-step notes rather than held duration.

Audio recording requires browser permission and a suitable guitar interface. It uses MediaRecorder, no monitoring, a 60-second safety limit and input-track cleanup on stop. The first bar of the decoded recording loops, without automatic timing alignment or time stretching. Import accepts audio files up to 30 MB. Export renders four repetitions plus a one-second tail as stereo 44.1 kHz PCM WAV.

Everything is session-only in browser memory. There is no automatic project saving; leaving/reloading loses the session. This warning is shown in the footer. No AI integration is implemented.

Validation: route builds and returns HTML successfully. Real MPK input, recording latency and audible output still require verification on the user's hardware; a successful build does not establish these.
