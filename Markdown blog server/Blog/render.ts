import { existsSync, readFileSync } from 'fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App, { type Post } from './App';
import { clientScript } from './theme';

const ROOT = '/storage/blog-site';
const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
};

const input = await Bun.stdin.text();
const target = input.slice(0, input.indexOf('\r\n')).split(' ')[1] || '/';
const url = new URL(target, 'http://localhost');

const base = process.env._3B_WORKFLOW_BASE_URL;
if (!base) throw new Error('Missing workflow base URL');
const path = (route: string) => new URL(`${base}${route}`).pathname;
const home = path('/');
const blog = path('/blog');

async function respond(status: string, headers: Record<string, string>, body: string | Uint8Array) {
  const head = `HTTP/1.1 ${status}\r\n${Object.entries(headers).map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`;
  await Bun.write(Bun.stdout, new Blob([head, body]));
}

// Images synced from the vault, stored by content hash.
const asset = url.searchParams.get('asset');
if (asset !== null) {
  const match = asset.match(/^[0-9a-f]{40}\.([a-z0-9]+)$/);
  const file = `${ROOT}/assets/${asset}`;
  if (!match || !TYPES[match[1]] || !existsSync(file)) {
    await respond('404 Not Found', { 'Content-Type': 'text/plain; charset=utf-8' }, 'Not found');
  } else {
    await respond('200 OK', {
      'Content-Type': TYPES[match[1]],
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options': 'nosniff',
    }, new Uint8Array(readFileSync(file)));
  }
  process.exit(0);
}

const site = existsSync(`${ROOT}/site.json`) ? JSON.parse(readFileSync(`${ROOT}/site.json`, 'utf8')) : null;
const posts: Post[] | null = site?.posts ?? null;
const slug = url.searchParams.get('post') ?? '';
const post = posts?.find(p => p.slug === slug);
const missing = Boolean(slug) && !post;

const escape = (text: string) => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const title = post ? `${post.title} · Joe Donovan` : 'Joe Donovan';
const description = post
  ? post.content.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*_`~\-|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
  : 'Writing by Joe Donovan.';
const css = await Bun.file('./output.css').text();
const html = renderToStaticMarkup(createElement(App, { posts, slug, home, blog }));
// Older links used #slug on /blog; send them to the post's page.
const legacy = `<script>if(!location.search&&location.hash.length>1)location.replace('?post='+location.hash.slice(1)+location.hash)</script>`;

await respond(missing ? '404 Not Found' : '200 OK', {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=60',
}, `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><meta name="description" content="${escape(description)}"><meta property="og:title" content="${escape(post?.title ?? 'Joe Donovan')}"><meta property="og:description" content="${escape(description)}"><meta property="og:type" content="${post ? 'article' : 'website'}"><link rel="icon" type="image/svg+xml" href="${path('/favicon.svg')}"><script>${clientScript}</script><style>${css}</style>${slug ? '' : legacy}</head><body>${html}</body></html>`);
