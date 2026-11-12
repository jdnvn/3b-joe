A browser-based music studio with a compact, neutral workspace. The existing `/piano-lab` route and space authentication are unchanged.

Four tracks: synthesized drums, keys, bass, and one recorded/imported audio clip. Includes a 16-step one-bar editor, live MIDI pad learning keyed by device/channel/note, short note audition and step capture, mute/solo/volume, metronome, chord presets with keyboard highlights, and offline four-bar stereo WAV export.

All session data stays in browser memory. Reloading loses patterns, audio and pad assignments; export before leaving. No server uploads, connectors, AI calls or volumes. Guitar capture requests microphone permission only on click, disables audio processing, stops at 60 seconds and releases the input. Monitoring is off. Playback uses the first bar of audio without stretching or trimming controls.

This is a compact loop instrument, not feature parity with Ableton. No arrangement timeline, project save, plugins, count-in, sustained MIDI note recording or AI coach. The learning tab is a concise static guide. Previous lesson/theory source files remain in the step but are not mounted by the new application.

See the step README for implementation details and hardware verification limits.
