Minimal React homepage at `/`: Joe Donovan, the tagline "welcome to my corner of the internet", and a list of underlined links — the blog at `/blog` and GitHub (`github.com/jdnvn`, opens in a new tab). Uses the same monospace styling as the blog. The blog link is derived from `_3B_WORKFLOW_BASE_URL` so draft navigation stays in the draft.

A small colored dot in the header shows the current color theme; hovering it (or tapping it on a phone) slides out the other options (Moss, Sand, Tide, Clay, Dusk). Each theme has light and dark palettes that follow the system setting; the choice is saved in the visitor's browser and shared with `/blog`. Links and theme dots make a crisp switch-like click, synthesized with Web Audio (no audio files). It plays on press rather than release so it lands with the click, one tick per click; touch plays on lift instead so scrolling stays silent, and each theme dot is pitched slightly differently. `theme.tsx` and `themes.css` are identical copies of the files in the Blog step.

Because `/` is the host's catch-all route, Home also serves the site-wide favicon at `/favicon.svg`. It's a pixel-art smiley face (sparkly eyes, pink cheeks) on a tile in the blog's ink and paper colors, and it switches palette with the system's light or dark theme. Both Home and Blog link to it.

No API calls, storage or downstream steps. Public when live; draft access requires space membership.

