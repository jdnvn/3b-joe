Public blog at `/blog`, rendered on the server from the `blog-site` volume (mounted read-only) that the Sync step fills from the `jdnvn/blog` GitHub repo. Pages are plain HTML with no client-side data fetching, so readers, search engines, and link previews all see the full content.

- `/blog` lists published post titles and UTC dates, newest first.
- `/blog?post=<slug>#<slug>` shows the continuous feed of all posts, scrolled to that post, with the post's title and description in the page metadata. An unknown slug returns 404.
- `/blog?asset=<sha>.<ext>` serves synced images with long-lived caching and a sandboxing content security policy.
- Old `/blog#<slug>` links are redirected to the post's page.
- Before the first sync, the page says posts are on their way.
- Every page links the site favicon, which the Home step serves at `/favicon.svg`.

Markdown is rendered with react-markdown and GitHub-flavored Markdown (tables, task lists, strikethrough); raw HTML is not rendered and images load lazily. Draft routes require space membership.

A small colored dot in the header shows the current color theme; hovering it (or tapping it on a phone) slides out the other options (Moss, Sand, Tide, Clay, Dusk), each with light and dark palettes that follow the system setting. The picker always reserves room for all five dots, so opening it never reflows the header. A small inline script applies the saved choice from the visitor's browser before the page paints, so there's no flash, and the same choice carries over to `/`. Without JavaScript the picker is hidden and the default Moss theme is used. Links and theme dots make a crisp switch-like click, synthesized with Web Audio (no audio files). It plays on press rather than release so it lands with the click, one tick per click; touch plays on lift instead so scrolling stays silent, and each theme dot is pitched slightly differently. The audio engine is created on page load and woken by the first press, tap or key anywhere on the page (and recovered after phone interruptions such as calls), so clicks aren't held up by start-up. Same-tab links wait for their click to finish playing (at most 250ms) before navigating, so the sound isn't cut off. Phones in silent mode stay silent. `theme.tsx` and `themes.css` are identical copies of the files in the Home step.
