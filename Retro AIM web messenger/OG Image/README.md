Serves the Open Graph preview image for the messenger at the public route `/og.png`.

Triggered only by HTTP GET (no upstream steps). The design is written as an SVG string in [script.ts](script.ts) — Windows XP blue gradient, the AIM running-man logo from [logo.svg](logo.svg), the product name and tagline, the site URL, and a mock buddy-list window — and rendered to a 1200×630 PNG with `@resvg/resvg-js` using the image's Liberation Sans system fonts. The response is a complete HTTP message with `Content-Type: image/png` and a one-hour cache header.

The route is `public` because social and chat crawlers fetch it unauthenticated. It exposes no data. Draft access stays space-private until published.

Meta tags referencing this image live in [AIM App/render.ts](<../AIM App/render.ts>); update the tagline in both places if it changes.
