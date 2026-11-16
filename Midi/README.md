A browser-based music studio with a compact, neutral workspace. The existing `/piano-lab` route and space authentication are unchanged.

Four tracks: drums, keys, bass and recorded/imported guitar audio. Includes a one-bar 16-step editor, 12 synthesized drum kits, 32 synthesized instrument presets, sustained polyphonic input, note capture, software arpeggiator with latch, per-track sound controls, mute/solo, metronome and four-bar stereo WAV export with an effects tail.

MIDI supports learned hardware pads and eight learned CC knob controls. Optional Auto-connect reuses previously granted browser MIDI permission on later visits. The MPK hardware arp is supported as incoming notes; MIDI clock synchronization is not provided. Initial permission and audio activation still require browser interaction.

The interface provides a custom accent picker and presets, system light/dark colors, Manrope/DM Mono fonts and distinct dark pressed-key feedback. Color, pad/knob mappings and auto-connect are stored locally. Fonts load from Google Fonts with fallbacks.

Music sessions remain in browser memory. Reloading loses patterns and recorded audio: export before leaving. No server uploads, connectors, AI calls or named volumes. Guitar recording requests permission on click, disables processing, has no input monitoring, and stops at 60 seconds. Playback uses the first bar without time stretching or automatic alignment.

This remains a compact loop studio, not Ableton feature parity. No project saving, arrangement timeline, sampled sound-pack imports, plugin hosting, count-in or AI coach. See [step documentation](<Piano Lab/README.md>) for detailed behavior, limitations and verification status.
