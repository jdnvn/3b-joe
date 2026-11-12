React blog at `/blog`. The default view lists published post titles and UTC dates, newest first. Clicking a title sets its URL hash and opens a continuous full-text feed, scrolled to that post; all published posts remain in chronological order for scrolling in either direction. Existing hash links work on initial load. All posts links return to the index; Joe Donovan links to the homepage at `/`.

Uses direct API calls to `/blog-api` through runtime branch-aware paths, with no downstream workflow links. Markdown rendering does not permit raw HTML, and images load lazily. Individual records and editing remain unchanged.

The page is configured public in Live but the API remains space-protected. Anonymous readers cannot fetch posts until a separate public read-only endpoint is provided. Draft routes require space membership.
