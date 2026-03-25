Serves the space's landing page at the root path `/`.

Because `route = "/"` is a catch-all, this single React app also handles unknown paths: the client reads `window.location.pathname` and renders a friendly **404** for anything other than `/`. No backend data — the shell renders immediately.

The trigger is the root HTTP route, restricted to space members (`route_auth` defaults to `space`).
