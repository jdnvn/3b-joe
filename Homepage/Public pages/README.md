Serves `GET /public-pages`, used by the [homepage](<../Homepage/App.tsx>) to render a link list.

Calls the 3B REST API `GET /api/v1/links?space_id=0a5HqwABsn1s&type=webpage` through the attached 3B connector and returns `{ "pages": [{ "title", "url", "workflow" }] }`. The connector's API key only sees spaces it has been granted access to, so an empty list means the key lacks access to the Joe space.
