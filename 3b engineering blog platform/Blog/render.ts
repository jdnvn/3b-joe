const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();
const logo = await Bun.file('./logo.svg').text();
const favicon = `data:image/svg+xml,${encodeURIComponent(logo.replace('currentColor', '#ededed'))}`;
const basePath = process.env._3B_BRANCH_ID
  ? `/__3b/branch/${process.env._3B_BRANCH_ID}${process.env.ROUTE_PATH ?? ''}`
  : process.env.ROUTE_PATH ?? '';

console.log(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>3b engineering</title>
  <meta name="color-scheme" content="dark">
  <meta name="description" content="Engineering notes from the people building 3b.">
  <style>html,body{background:#000}</style>
  <link rel="icon" type="image/svg+xml" href="${favicon}">
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>window.__ROUTE_PATH__=${JSON.stringify(basePath).replaceAll('</script', '<\\/script')};</script>
  <script type="module">${js}</script>
</body>
</html>`);
