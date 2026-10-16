import { readFileSync } from 'fs';

const stdin = readFileSync(0, 'utf-8');
const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();

console.log(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>face to face · video call</title>
  <link rel="icon" href="data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#0a0b0d"/><circle cx="12" cy="16" r="5.5" fill="#d6ff3f"/><circle cx="21" cy="16" r="5.5" fill="none" stroke="#d6ff3f" stroke-width="2.2"/></svg>',
  )}">
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>window.__STDIN__=${JSON.stringify(stdin).replaceAll('</script', '<\\/script')};window.__CONTINUATION_PATHS__=${(process.env.CONTINUATION_PATHS ?? '[]').replaceAll('</script', '<\\/script')};window.__ROUTE_PATH__=${JSON.stringify(process.env.ROUTE_PATH ?? '').replaceAll('</script', '<\\/script')};</script>
  <script type="module">${js}</script>
</body>
</html>`);
