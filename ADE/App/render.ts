const js = (await Bun.file("./bundle.js").text()).replaceAll("</script", "<\\/script");
const css = await Bun.file("./output.css").text();
const base = process.env._3B_WORKFLOW_BASE_URL!;
const routePath = new URL(`${base}${process.env.ROUTE_PATH ?? ""}`).pathname;
const apiPath = new URL(`${base}/ade/api`).pathname;
const globals = JSON.stringify({ __ROUTE_PATH__: routePath, __API__: apiPath }).replaceAll("</script", "<\\/script");

const body = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ade</title>
  <style>${css}</style>
</head>
<body class="bg-neutral-950">
  <div id="root"></div>
  <script>Object.assign(window, ${globals});</script>
  <script type="module">${js}</script>
</body>
</html>`;

process.stdout.write(
  `HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`,
);
