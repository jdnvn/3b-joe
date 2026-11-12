const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();
const base = process.env._3B_WORKFLOW_BASE_URL;
if (!base) throw new Error('Missing workflow base URL');
const path = (route: string) => new URL(`${base}${route}`).pathname;
const config = { home: path('/'), api: path('/blog-api'), blog: path('/blog'), editor: path('/blog-editor') };
const title = process.env.ROUTE_PATH === '/blog' ? 'Joe Donovan' : 'Blog editor';
process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><style>${css}</style></head><body><div id="root"></div><script>window.__APP_CONFIG__=${JSON.stringify(config).replaceAll('<', '\\u003c')};window.__ROUTE_PATH__=${JSON.stringify(path(process.env.ROUTE_PATH || '/blog'))};</script><script type="module">${js}</script></body></html>`);
