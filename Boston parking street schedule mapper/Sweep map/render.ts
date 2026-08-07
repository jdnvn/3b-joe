const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();

console.log(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0a0d12">
  <meta name="description" content="Colour-coded map of Boston street cleaning schedules. Green means park here, red means move your car.">
  <title>sweepmaps — Boston street cleaning</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.ico?t=sweepmaps">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap">
  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>window.__BRANCH_ID__=${JSON.stringify(process.env._3B_BRANCH_ID ?? '')};</script>
  <script type="module">${js}</script>
</body>
</html>`);
