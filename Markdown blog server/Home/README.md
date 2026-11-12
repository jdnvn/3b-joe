Minimal React homepage at `/`: Joe Donovan, the tagline "welcome to my corner of the internet", and a list of underlined links — the blog at `/blog` and GitHub (`github.com/jdnvn`, opens in a new tab). Uses the same monospace styling as the blog. The blog link is derived from `_3B_WORKFLOW_BASE_URL` so draft navigation stays in the draft.

Because `/` is the host's catch-all route, Home also serves the site-wide favicon at `/favicon.svg`. It's a pixel-art smiley face (sparkly eyes, pink cheeks) on a tile in the blog's ink and paper colors, and it switches palette with the system's light or dark theme. Both Home and Blog link to it.

No API calls, storage or downstream steps. Public when live; draft access requires space membership.
