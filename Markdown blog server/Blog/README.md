Public blog at `/blog`, rendered on the server from the `blog-site` volume (mounted read-only) that the Sync step fills from the `jdnvn/blog` GitHub repo. Pages are plain HTML with no client-side data fetching, so readers, search engines, and link previews all see the full content.

- `/blog` lists published post titles and UTC dates, newest first.
- `/blog?post=<slug>#<slug>` shows the continuous feed of all posts, scrolled to that post, with the post's title and description in the page metadata. An unknown slug returns 404.
- `/blog?asset=<sha>.<ext>` serves synced images with long-lived caching and a sandboxing content security policy.
- Old `/blog#<slug>` links are redirected to the post's page.
- Before the first sync, the page says posts are on their way.
- Every page links the site favicon, which the Home step serves at `/favicon.svg`.

Markdown is rendered with react-markdown and GitHub-flavored Markdown (tables, task lists, strikethrough); raw HTML is not rendered and images load lazily. Draft routes require space membership.
