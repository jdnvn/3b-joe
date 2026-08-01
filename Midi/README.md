An interactive music-making lab for a guitarist learning piano — built for someone who knows how music should feel but doesn't know the names for any of it. It's a single-page web app: no external services, no stored data, nothing written anywhere.

**Trigger:** open `/piano-lab` in a browser. The route is restricted to members of this space.

Everything happens client-side in the one step, [Piano Lab](<Piano Lab/README.md>):

- **Chords by vibe** — pick a mood, get the chords, with the exact keys and finger numbers marked on an on-screen keyboard
- **Guitar chords, on keys** — tap a shape you already know on guitar and see where it lives on a piano
- **Drum kit** — eight synthesized drums, preset grooves, a 16-step sequencer, and playable pads, so there's something to play along to
- **Selectable sounds** — electric piano, organ, dreamy pad, music box and more
- **Theory tools**, collapsed behind a toggle — note names, chord detection, progressions and voicings, for whenever the names start to matter

Input comes from a MIDI controller via the Web MIDI API, or the computer keyboard (`A`–`'` for notes, `Z`–`,` for drums). All sound is generated with WebAudio — no samples to load.

The step returns the full HTML page as its HTTP response. There are no downstream steps, no connectors and no side effects.

Requires a Chromium-based browser for MIDI — Safari and Firefox don't ship Web MIDI, and the page says so and falls back to the computer keyboard. Everything else works in any browser.

Pointers for common changes:

- New vibe, new chord set, or another guitar shape — [Piano Lab/vibes.ts](<Piano Lab/vibes.ts>)
- New groove or drum sound — [Piano Lab/drums.ts](<Piano Lab/drums.ts>)
- New keyboard sound — the `PRESETS` list in [Piano Lab/synth.ts](<Piano Lab/synth.ts>)
- Layout and copy — [Piano Lab/App.tsx](<Piano Lab/App.tsx>) and [Piano Lab/components](<Piano Lab/components>)
