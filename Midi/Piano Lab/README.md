A browser-based piano and music-making lab for a guitarist learning keys, aimed at someone who knows how music *feels* but not what any of it is called. It runs entirely client-side: it reads a MIDI controller via the [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API) and makes all its sound with WebAudio, so there's no server round-trip and no audio files.

**Trigger:** HTTP route `/piano-lab` (space members only), rendered by [App.tsx](App.tsx).

The page leads with the beginner-friendly tools and hides the theory behind a toggle.

| Panel | What it does |
|---|---|
| Keyboard | Marks the exact keys to hold, with `L`/`R` hand and finger numbers printed on the keys. Also shows a faint wash of the notes that are safe to improvise with. |
| Learn the ropes | Eight lessons that build a mental model of the instrument — the repeating twelve-key pattern, the two hands' jobs, "skip a key" chords, major↔minor as one key moving, moving a shape, adding a fourth note, timing, and riffing. Each step marks itself done by listening to what gets played, not by clicking. Progress is kept in `localStorage`. |
| Guitar chords, on keys | Tap a shape you already know on guitar (`G`, `Em`, `A7`, `Cadd9`…) and it lights up on the keyboard. |
| Chords by vibe | Pick a mood — smoky jazz, dreamy, sad but pretty, gospel, funky, lo-fi, cinematic, tense — and get its chords, a groove tip, and a guitar translation. Transposable via the higher/lower selector. |
| Drum kit | Eight synthesized drum voices, a 16-step sequencer with eight preset grooves, tempo and swing, playable pads, and hardware pad support. |
| Theory tools (collapsed) | The original note-name readout, chord detection, diatonic progressions and voicing explorer. |

**Hardware pads.** Note-ons that match the pad map — or arrive on MIDI channel 10 — are routed to drums instead of the piano, with velocity controlling how hard the drum hits. Both common Akai MPK Mini bank-A layouts (notes 36–43 and 48–55) are mapped by default, and any pad can be relearned by clicking *reassign* and hitting it; the map persists in `localStorage`. See [pads.ts](pads.ts).

Sound is selectable in the header: electric piano, bright piano, organ, dreamy pad, smoky keys, music box, plucked string.

Code layout:

- [audio.ts](audio.ts) — the single shared `AudioContext`, master bus and noise buffer used by both the keys and the drums, so they stay in sync.
- [synth.ts](synth.ts) — pitched voices and the selectable sound presets.
- [drums.ts](drums.ts) — drum voice synthesis, groove presets, and the lookahead step sequencer.
- [pads.ts](pads.ts) — hardware pad mapping, defaults and persistence.
- [lessons.ts](lessons.ts) — the lesson content and the shape of each "played it right" check.
- [vibes.ts](vibes.ts) — the vibe→chords library, the guitar-shape library, and the code that turns a chord into specific keys and finger numbers.
- [theory.ts](theory.ts) — chord detection, intervals, diatonic progressions and voicings for the theory panel.
- [useMidi.ts](useMidi.ts) — MIDI input and pad routing, plus the computer-keyboard fallback wiring in [App.tsx](App.tsx).
- [components/](components) — one file per panel.

The computer-keyboard fallback uses `A`–`'` for pitches and `Z`–`,` for drums, so the two never collide.

Requires a Chromium-based browser for MIDI (Web MIDI is unsupported in Safari and Firefox by default). Everything else, including all the sound, works anywhere.
