const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();

console.log(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Counsel — AI Contract Lifecycle</title>
  <meta name="description" content="Counsel is an AI legal desk that drafts, stores, reads back, and stress-tests your agreements — and exports clean documents to Word.">
  <meta name="theme-color" content="#7c2d2d">
  <link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20width='32'%20height='32'%20rx='6'%20fill='%231c1812'/%3E%3Ctext%20x='16'%20y='23'%20font-family='Georgia,serif'%20font-size='20'%20font-weight='700'%20text-anchor='middle'%20fill='%23f3efe6'%3EC%3C/text%3E%3Ccircle%20cx='25'%20cy='22'%20r='2'%20fill='%237c2d2d'/%3E%3C/svg%3E">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Counsel">
  <meta property="og:title" content="Counsel — Your legal desk, on call.">
  <meta property="og:description" content="An AI legal desk that drafts, stores, reads back, and stress-tests your agreements — and exports clean documents to Word.">
  <meta property="og:image" content="https://joe.original.3b.run/clm-og.svg">
  <meta property="og:image:type" content="image/svg+xml">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Counsel — AI Contract Lifecycle">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Counsel — Your legal desk, on call.">
  <meta name="twitter:description" content="An AI legal desk that drafts, stores, reads back, and stress-tests your agreements — and exports clean documents to Word.">
  <meta name="twitter:image" content="https://joe.original.3b.run/clm-og.svg">

  <style>${css}</style>
</head>
<body>
  <div id="root"></div>
  <script>window.__CONTINUATION_PATHS__=${(process.env.CONTINUATION_PATHS ?? '[]').replaceAll('</script', '<\\/script')};window.__ROUTE_PATH__=${JSON.stringify(process.env.ROUTE_PATH ?? '').replaceAll('</script', '<\\/script')};</script>
  <script type="module">${js}</script>
</body>
</html>`);
