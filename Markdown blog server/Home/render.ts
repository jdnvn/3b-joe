import { clientTag } from './theme';

const input = await Bun.stdin.text();
const target = input.slice(0, input.indexOf('\r\n')).split(' ')[1] || '/';
const requested = new URL(target, 'http://localhost').pathname;

// Home is the host's catch-all route, so it also serves the site-wide favicon.
if (requested.endsWith('/favicon.svg')) {
  const icon = await Bun.file('./favicon.svg').text();
  process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: image/svg+xml\r\nCache-Control: public, max-age=86400\r\nX-Content-Type-Options: nosniff\r\n\r\n${icon}`);
  process.exit(0);
}
// The 1200×630 link preview image, drawn at build time by og.ts.
if (requested.endsWith('/og-image.png')) {
  const png = new Uint8Array(await Bun.file('./og-image.png').arrayBuffer());
  const head = `HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nContent-Length: ${png.length}\r\nCache-Control: public, max-age=86400\r\nX-Content-Type-Options: nosniff\r\n\r\n`;
  await Bun.write(Bun.stdout, new Blob([head, png]));
  process.exit(0);
}

const js = (await Bun.file('./bundle.js').text()).replaceAll('</script', '<\\/script');
const css = await Bun.file('./output.css').text();
const base = process.env._3B_WORKFLOW_BASE_URL;
if (!base) throw new Error('Missing workflow base URL');
const path = (route: string) => new URL(`${base}${route}`).pathname;
const config = { blog: path('/blog') };
const title = 'Joe Donovan';
const description = "Joe Donovan's corner of the internet: a blog of notes and writing, plus links to his work on GitHub.";
const url = `${base}/`;
const image = `${base}/og-image.png`;
const meta = `<meta name="description" content="${description}"><link rel="canonical" href="${url}"><meta property="og:type" content="website"><meta property="og:site_name" content="Joe Donovan"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${url}"><meta property="og:image" content="${image}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Joe Donovan — welcome to my corner of the internet, beside an ASCII moon over mountains"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${image}">`;
process.stdout.write(`HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>${meta}<link rel="icon" type="image/svg+xml" href="${path('/favicon.svg')}">${clientTag}<style>${css}</style></head><body><div id="root"></div><script>window.__APP_CONFIG__=${JSON.stringify(config).replaceAll('<', '\\u003c')};window.__ROUTE_PATH__=${JSON.stringify(path(process.env.ROUTE_PATH || '/blog'))};</script><script type="module">${js}</script></body></html>`);
