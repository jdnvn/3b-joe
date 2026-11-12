import { clientScript } from './theme';

const input = await Bun.stdin.text();
const target = input.slice(0, input.indexOf('\r\n')).split(' ')[1] || '/';
const requested = new URL(target, 'http://localhost').pathname;

// Home is the host's catch-all route, so it also serves the site-wide favicon.
if (requested.endsWith('/favicon.svg')) {
  const icon = await Bun.file('./favicon.svg').text();
  process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: image/svg+xml\r\nCache-Control: public, max-age=86400\r\nX-Content-Type-Options: nosniff\r\n\r\n${icon}`);
  process.exit(0);
}

const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();
const base = process.env._3B_WORKFLOW_BASE_URL;
if (!base) throw new Error('Missing workflow base URL');
const path = (route: string) => new URL(`${base}${route}`).pathname;
const config = { blog: path('/blog') };
const title = 'Joe Donovan';
process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="icon" type="image/svg+xml" href="${path('/favicon.svg')}"><script>${clientScript}</script><style>${css}</style></head><body><div id="root"></div><script>window.__APP_CONFIG__=${JSON.stringify(config).replaceAll('<', '\\u003c')};window.__ROUTE_PATH__=${JSON.stringify(path(process.env.ROUTE_PATH || '/blog'))};</script><script type="module">${js}</script></body></html>`);
