Proxies Google Photorealistic 3D Tiles (Map Tiles API) for the [ZooMass 3D](../ZooMass%203D/README.md) game so the Google Maps API key stays server-side — the browser only ever talks to this route.

Any request under `/zoomass-tiles/v1/...` is forwarded to `https://tile.googleapis.com/v1/...` with the connector injecting the key; a bare request serves the tileset root. JSON tileset responses have their absolute `/v1/...` URIs rewritten to stay under this proxy (branch-prefix aware); binary glTF tiles pass through untouched with long cache headers.
