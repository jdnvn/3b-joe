import { existsSync, readFileSync } from 'fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App, { postPath, type Post } from './App';
import { clientTag } from './theme';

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

// Each post has its own page at /blog/<slug>. Old /blog?post=<slug> links redirect there.
const legacySlug = url.searchParams.get('post');
if (legacySlug) {
  await respond('301 Moved Permanently', {
    Location: postPath(blog, legacySlug),
    'Cache-Control': 'public, max-age=3600',
    'Content-Type': 'text/plain; charset=utf-8',
  }, 'Moved');
  process.exit(0);
}
let slug = url.pathname.replace(/^\/blog(?=\/|$)/, '').replace(/^\/+|\/+$/g, '');
try { slug = decodeURIComponent(slug); } catch {}

const site = existsSync(`${ROOT}/site.json`) ? JSON.parse(readFileSync(`${ROOT}/site.json`, 'utf8')) : null;
const posts: Post[] | null = site?.posts ?? null;
const post = posts?.find(p => p.slug === slug);
const missing = Boolean(slug) && posts !== null && !post;

const escape = (text: string) => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const title = post ? `${post.title} · Joe Donovan` : 'Joe Donovan';
const description = post
  ? post.content.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*_`~\-|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
  : 'Writing by Joe Donovan.';
const canonical = post ? `${base}${postPath('/blog', post.slug)}` : slug ? '' : `${base}/blog`;
const css = await Bun.file('./output.css').text();
const html = renderToStaticMarkup(createElement(App, { posts, slug, home, blog }));

// Post pages: the header scrolls away as usual while reading down. Scrolling back up (by more than a few
// pixels, once it's out of view) slides it down from the top of the screen; scrolling down slides it away
// again, and back at the top of the page it returns to its normal place. It stays put while the theme
// picker is open or something in it has keyboard focus (focus left behind by a click doesn't count).
// Pages are swapped in place when moving around the site (see theme.tsx), so this script can run
// several times in one document: each run stops the previous one, and a run whose header has been
// swapped out stops itself.
function headroom() {
  const w = window as any;
  w.stopHeadroom?.();
  const header = document.querySelector<HTMLElement>('.headroom');
  const main = header?.parentElement;
  if (!header || !main) return;
  const listening = new AbortController();
  w.stopHeadroom = () => listening.abort();
  const SLACK = 8;
  let last = -1, run = 0, queued = false;
  const update = () => {
    queued = false;
    if (!header.isConnected) return listening.abort();
    const root = document.documentElement;
    // Clamp away the rubber-band overscroll at either end, so a bounce doesn't count as scrolling.
    const y = Math.min(Math.max(scrollY, 0), Math.max(0, root.scrollHeight - innerHeight));
    const delta = last < 0 ? 0 : y - last;
    last = y;
    // Reading progress for the 2px line along the pinned header's bottom edge.
    const room = root.scrollHeight - innerHeight;
    header.style.setProperty('--read', String(room > 0 ? y / room : 1));
    run = delta * run > 0 ? run + delta : delta;
    // The header is the first thing in <main>, so its normal position is the top of <main>.
    const top = main.getBoundingClientRect().top + scrollY;
    const bottom = top + header.offsetHeight;
    const list = header.classList;
    if (y <= top) return list.remove('on', 'hidden');
    if (list.contains('on')) {
      if (run > SLACK && !header.querySelector('.theme-picker.open')) list.add('hidden');
      else if (run < -SLACK || y <= bottom) list.remove('hidden');
    } else if (run < -SLACK && y > bottom) {
      // Pin it just above the screen without animating, then slide it in.
      list.add('on', 'hidden', 'instant');
      void header.offsetHeight;
      list.remove('instant', 'hidden');
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true, signal: listening.signal });
  addEventListener('resize', queue, { signal: listening.signal });
  update();
}
const headroomScript = `<script>(${headroom.toString()})()</script>`;

// The oldest links used /blog#<slug>; send them to the post's page.
const legacy = `<script>if(location.hash.length>1)location.replace(${JSON.stringify(blog + '/')}+encodeURIComponent(location.hash.slice(1)))</script>`;

await respond(missing ? '404 Not Found' : '200 OK', {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, max-age=60',
}, `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><meta name="description" content="${escape(description)}"><meta property="og:title" content="${escape(post?.title ?? 'Joe Donovan')}"><meta property="og:description" content="${escape(description)}"><meta property="og:type" content="${post ? 'article' : 'website'}">${canonical ? `<link rel="canonical" href="${escape(canonical)}"><meta property="og:url" content="${escape(canonical)}">` : ''}<link rel="icon" type="image/svg+xml" href="${path('/favicon.svg')}">${clientTag}<style>${css}</style>${slug ? '' : legacy}</head><body>${html}${post ? headroomScript : ''}</body></html>`);
