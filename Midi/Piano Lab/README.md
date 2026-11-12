Serves a browser music studio on the existing space-authenticated `/piano-lab` route. No downstream steps, connectors, server uploads, AI calls or volumes.

## Interface and preferences

The compact interface uses Manrope with DM Mono numeric displays, loaded from Google Fonts with local fallbacks. It follows the system light/dark theme. The color picker and six swatches customize the accent color; foreground contrast and a separate darker pressed-key color are computed for the selected color.

Keys distinguish chord targets (tint) from active input (dark fill, inset shadow and white indicator). Input supports multiple simultaneous notes from pointer capture, computer keys and MIDI; release, pointer cancellation, blur, device disconnection and All notes off clear held input. Bass displays actual MIDI pitches rather than mismatched shifted highlights.

Color, auto-connect preference and learned pad/knob assignments use validated, workflow-namespaced localStorage. Blocked storage falls back to session-only preferences. Music patterns and recorded audio are not persisted. Export before reloading.

## Audio

- `sounds.ts`: 32 original synthesized instrument presets across Keys, Organs, Bells, Plucks, Leads, Pads and Bass; 12 synthesized drum kits, each with eight voices. These are not sampled instrument packs or exact hardware emulations.
- `studio.ts`: sustained polyphonic input with note-offs, synthesis envelopes/harmonics/FM/detuning, per-track filter/resonance/delay/volume, master volume, one-bar lookahead sequencer, software arpeggiator, offline four-bar WAV export plus a four-second effects tail.
- `App.tsx`: track editor, keyboard and pads, settings, knob controls, guitar capture/import and Quick start.
- `controller.ts`: device connection, MIDI note/CC routing, learning and local preferences.
- `globals.css`: layout and color-aware key feedback.
- Previous components and audio files remain but are unused by the current app.

Live note capture snaps starts to the current sixteenth step and rounds held duration to steps (up to one bar). Arp capture records emitted notes, not the underlying held chord. Only the stored pattern is exported; live unrecorded playing and the metronome are excluded. Export uses current sounds and effect settings, not automation.

## MIDI and arpeggiator

Chrome/Edge recommended. Connect MIDI explicitly for initial permission. Optional Auto-connect attempts reconnection on future loads only when the browser reports permission already granted. Granted connections track hotplug changes. Audio still needs a browser user gesture; Enable audio is independent of MIDI permission.

Pads learn device ID/channel/note, with common GM channel-10 drum notes as fallback. Keys/pads sending identical channel/note messages cannot be distinguished; use separate hardware channels. Note-offs and zero-velocity note-ons release held notes. Channel-mode all-notes-off releases the corresponding device/channel.

Eight knobs learn device/channel/CC: track volume, brightness, resonance, attack, release, delay, arp rate, master volume. The first six follow the selected track; attack/release apply to newly triggered pitched voices. Absolute CC and two's-complement relative CC modes are supported. Learning excludes CC 120–127 channel-mode messages. The first learning message assigns without jumping the value; subsequent movements control it. Hardware controls configured for non-CC messages must be changed in the MPK editor. Device ID changes may require relearning.

Software arp supports up, down, up/down and random order, quarter/eighth/sixteenth/thirty-second rates, one to three octaves, and latch. Hold a chord (or preview a chord with latch) to use it, even with transport stopped. All notes off clears latch. The MPK's hardware arp works through its emitted note events: leave the software arp off and use the MPK's internal clock. No MIDI clock input/output synchronization is implemented.

## Guitar recording

Requires a suitable audio interface and microphone permission. MediaRecorder capture is manual, with processing disabled, no monitoring, a 60-second safety limit and input-track cleanup. First-bar playback is not automatically aligned, trimmed or time-stretched. Audio import is limited to 30 MB. No project saving or arrangement timeline is implemented.

## Validation

The route builds and returns HTML. Offline software audio tests rendered all 32 instrument presets and 96 drum voices at both 22.05 and 44.1 kHz, with finite, non-silent output. WAV format/output, muted export silence and software arp order/release/latch/stop checks passed. Browser tools were unavailable because the page was not open. Physical MPK knobs/pads, hardware arp timing, microphone recording latency, visual appearance and real-device audible output remain unverified.
