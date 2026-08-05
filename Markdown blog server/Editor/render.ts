import { readFileSync } from 'fs';

const stdin = readFileSync(0, 'utf-8');
const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();
const styleHtml = process.env.STYLE_HTML ?? '';

console.log(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${styleHtml}
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>window.__STDIN__=${JSON.stringify(stdin).replaceAll('</script', '<\\/script')};window.__CONTINUATION_PATHS__=${(process.env.CONTINUATION_PATHS ?? '[]').replaceAll('</script', '<\\/script')};window.__ROUTE_PATH__=${JSON.stringify(process.env.ROUTE_PATH ?? '').replaceAll('</script', '<\\/script')};</script>
  <script type="module">${js}</script>
</body>
</html>`);
