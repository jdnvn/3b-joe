An interactive full-screen circle-mesh toy, served at `/w2w` (space members only).

The mesh is a seeded grid of circles and corner squares drawn in SVG. Cells near a
trailing focal point that follows the cursor stay in colour; everything else is
desaturated through an SVG filter. Clicking a circle plays a synthesised note and
fires a ripple wave; hidden "key" circles near the centre each reveal one character
of the scrambled `WORDS TO WORKFLOWS` badge, and completing it triggers an explosion
of colour plus a note flourish. Pressing space reshuffles the palette and seed;
letter keys play notes; shift+option+D toggles light/dark.

Ported from the `InteractiveCircleMeshPage` component removed in
[tines/3B#8692](https://github.com/tines/3B/pull/8692).

- [App.tsx](App.tsx) — the page
- [sounds.ts](sounds.ts) — WebAudio synth bank (four voices, convolution reverb)
- [colors.ts](colors.ts) — brand colour names
- [useColorMode.ts](useColorMode.ts) — light/dark handling
- [globals.css](globals.css) — the brand colour-ramp CSS variables the page draws with
