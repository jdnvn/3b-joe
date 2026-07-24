import { readFileSync } from 'fs';

const stdin = readFileSync(0, 'utf-8');
const js = await Bun.file('./bundle.js').text();
const css = await Bun.file('./output.css').text();
const designStyle = process.env.DESIGN_STYLE ?? '';

console.log(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${designStyle}
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>window.__STDIN__=${JSON.stringify(stdin)};window.__CONTINUATION_PATHS__=${process.env.CONTINUATION_PATHS ?? '[]'};</script>
  <script type="module" src="data:text/javascript;base64,${Buffer.from(js).toString('base64')}"></script>
</body>
</html>`);