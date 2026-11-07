// Serves the Mission Control single-page app. The page itself holds no data:
// it renders immediately and reads/writes through the Mission API (state) and
// Mission Commands routes, which sit under the same workflow base path.
const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();

const routePath = process.env.ROUTE_PATH ?? '/mission-control';

// Branch-aware prefix for every route of this workflow: empty in Live,
// /__3b/branch/<id> on a draft. Prefer the platform's base URL when present.
let prefix = process.env._3B_BRANCH_ID ? `/__3b/branch/${process.env._3B_BRANCH_ID}` : '';
const workflowBase = process.env._3B_WORKFLOW_BASE_URL;
if (workflowBase) {
  try {
    prefix = new URL(workflowBase).pathname.replace(/\/+$/, '');
  } catch {
    // keep the branch-derived prefix
  }
}

const boot = JSON.stringify({ api: `${prefix}/mission-control-api`, routePath: `${prefix}${routePath}` }).replaceAll('<', '\\u003c');

console.log(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Agent Mission Control</title>
  <meta name="description" content="Orchestrate, monitor and restrict multi-agent coding and research tasks: org tree, timeline, budgets, approvals and enforced policy.">
  <meta property="og:title" content="Agent Mission Control">
  <meta property="og:description" content="Orchestrate, monitor and restrict multi-agent tasks with policy enforced in code.">
  <meta name="theme-color" content="#0a0c0b">
  <link rel="icon" type="image/svg+xml" href="/favicon.ico?t=Mission%20Control">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>window.__AMC__=${boot};window.__ROUTE_PATH__=window.__AMC__.routePath;</script>
  <script type="module">${js}</script>
</body>
</html>`);
