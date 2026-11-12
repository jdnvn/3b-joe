// Shared with the Home step: keep /Home/theme.tsx and /Blog/theme.tsx identical.
export const THEMES = [
  { id: 'moss', label: 'Moss' },
  { id: 'sand', label: 'Sand' },
  { id: 'tide', label: 'Tide' },
  { id: 'clay', label: 'Clay' },
  { id: 'dusk', label: 'Dusk' },
] as const;

const DEFAULT = THEMES[0].id;

// The id of the inline <head> script. A page carrying it is one of this site's own pages, so links
// between such pages can swap the page in place (see "Moving between pages" below).
export const CLIENT_ID = 'site-client';

// Runs in the browser, inlined in <head> via clientTag. It applies the saved theme before first
// paint, handles picker clicks by delegation (so it works for both server-rendered and React
// markup), plays short synthesized click sounds, and moves between the site's pages in place.
function client(ids: string[], fallback: string, mark: string) {
  const root = document.documentElement;
  const key = 'theme';
  root.setAttribute('data-js', '');
  // Always set data-theme (the default included): the picker's CSS uses it to show the current heart on first paint.
  let initial = fallback;
  try {
    const saved = localStorage.getItem(key);
    if (saved && ids.includes(saved)) initial = saved;
  } catch {}
  root.dataset.theme = initial;

  const sync = () => {
    const current = root.dataset.theme || fallback;
    document.querySelectorAll<HTMLElement>('.theme-picker button')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === current)));
  };
  const close = () => document.querySelectorAll('.theme-picker.open').forEach(p => p.classList.remove('open'));

  // A short burst of filtered noise, like a small mechanical switch. Generated with Web Audio, so
  // there is nothing to download.
  //
  // The audio engine is the slow part: browsers start it suspended, only a press, tap or key may
  // wake it, and waking takes a moment (noticeably so on iPhones). So it is created as soon as the
  // page loads, woken by the first press anywhere on the page, and then kept awake for the rest of
  // the visit because links between the site's pages don't reload the document (see below). Only
  // the very first press of a visit can find it asleep.
  //
  // Awake isn't the end of it. Chrome (desktop and Android) watches what a page sends to the
  // speakers, and after 30 seconds of pure silence it quietly swaps the real output for a fake
  // one to save power. The engine still reports "running", but the next sound has to wait for the
  // real output to restart, which is easily a noticeable fraction of a second (longer with
  // Bluetooth). On a blog nearly every click comes more than 30 seconds after the last one, so
  // without help nearly every click would be late. Chrome skips that check while the page has a
  // node it must keep processing, such as an analyser whose output goes nowhere, so `hold` feeds
  // silence into one. That's inaudible, doesn't mark the tab as playing sound, and only stays on
  // while someone is around (see `stir` below), so an idle or hidden tab can still power down.
  const Context: typeof AudioContext | undefined = window.AudioContext || (window as any).webkitAudioContext;
  let audio: AudioContext | undefined;
  let noise: AudioBuffer | undefined;
  let keep: { source: AudioBufferSourceNode; pull: AnalyserNode; on: boolean } | undefined;
  let holding = false;
  const hold = (on: boolean) => {
    holding = on;
    if (!keep || keep.on === on || !audio) return;
    try {
      if (on) {
        keep.source.connect(keep.pull);
        keep.source.connect(audio.destination);
      } else keep.source.disconnect();
      keep.on = on;
    } catch {}
  };
  const ensure = () => {
    if (!Context) return;
    try {
      if (!audio || audio.state === 'closed') {
        audio = new Context({ latencyHint: 'interactive' });
        noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.04), audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        keep = undefined;
        try {
          // A looping buffer of zeros: silence that never ends.
          const source = audio.createBufferSource();
          source.buffer = audio.createBuffer(1, 128, audio.sampleRate);
          source.loop = true;
          const pull = audio.createAnalyser();
          pull.fftSize = 32;
          source.start();
          keep = { source, pull, on: false };
          if (holding) hold(true);
        } catch {}
      }
      return audio;
    } catch {}
  };
  // Wakes the engine. Outside a gesture the browser may refuse, which is harmless. Inside one it
  // also recovers from iPhone interruptions (calls, app switches); a context still stuck as
  // interrupted afterwards is dropped so the next gesture starts a fresh one.
  const wake = (gesture: boolean) => {
    const ctx = ensure();
    if (!ctx || ctx.state === 'running') return;
    if (gesture) {
      // Older iPhones only unlock audio once something actually plays inside a gesture.
      try {
        const silent = ctx.createBufferSource();
        silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        silent.connect(ctx.destination);
        silent.start();
      } catch {}
    }
    const settle = () => {
      if (gesture && audio === ctx && (ctx.state as string) === 'interrupted') {
        audio = undefined;
        ctx.close().catch(() => {});
      }
    };
    ctx.resume().then(settle, settle);
  };
  ensure();
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'])
    document.addEventListener(type, () => wake(true), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(false); });
  window.addEventListener('pageshow', () => { wake(false); stir(); });

  // Keep the output awake (see `hold` above) while the page is visible and someone has moved,
  // scrolled, tapped or typed in the last two minutes. After that Chrome may power it down again;
  // the next movement wakes it, and since the pointer moves to a link (or the page scrolls)
  // before a press, it's ready by the time the press lands.
  const IDLE = 120000;
  let lastInput = 0;
  let resting: ReturnType<typeof setTimeout> | undefined;
  const rest = () => {
    const idle = performance.now() - lastInput;
    if (idle < IDLE && !document.hidden) {
      resting = setTimeout(rest, IDLE - idle + 50);
      return;
    }
    resting = undefined;
    hold(false);
  };
  const stir = () => {
    lastInput = performance.now();
    if (document.hidden) return;
    if (!holding) hold(true);
    if (!resting) resting = setTimeout(rest, IDLE);
  };
  for (const type of ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'scroll', 'keydown'])
    window.addEventListener(type, stir, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => document.hidden ? hold(false) : stir());
  stir();

  // The latest tick and a promise that resolves once it has finished playing, so a link that
  // loads a whole new document can wait for it before leaving.
  let lastTick: { at: number; done: Promise<void> } | undefined;
  const play = (ctx: AudioContext, freq: number, volume: number) => {
    if (!noise) return;
    try {
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      // Full volume from the first sample (no fade-in), on the very next audio frame.
      const start = ctx.currentTime;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.025);
      source.connect(filter).connect(gain).connect(ctx.destination);
      lastTick = { at: performance.now(), done: new Promise(resolve => { source.onended = () => resolve(); }) };
      source.start(0);
      source.stop(start + 0.04);
    } catch {}
  };
  const tick = (freq: number, volume: number) => {
    const ctx = ensure();
    if (!ctx) return;
    if (ctx.state === 'running') return play(ctx, freq, volume);
    // Still waking up (the first press of a visit): play the moment it's ready, unless that takes
    // long enough that the tick would sound late, in which case it's better skipped.
    const asked = performance.now();
    ctx.resume().then(() => {
      if (audio === ctx && ctx.state === 'running' && performance.now() - asked < 100) play(ctx, freq, volume);
    }, () => {});
  };

  // One tick per click, on press rather than on click (which fires on release), so it lands with
  // the finger: mouse button down, pen down or finger down. On touch screens that means starting a
  // scroll with a finger on a link also ticks.
  const clickable = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('a[href], .theme-picker button') : null;
  const pitch = (el: HTMLElement) =>
    el.matches('.theme-picker button') ? 2400 + 260 * Math.max(0, ids.indexOf(el.dataset.theme!)) : 1700;
  document.addEventListener('pointerdown', e => {
    const el = e.button === 0 ? clickable(e.target) : null;
    if (el) tick(pitch(el), 0.5);
  }, { capture: true, passive: true });
  document.addEventListener('keydown', e => {
    const el = clickable(document.activeElement);
    if (el && !e.repeat && (e.key === 'Enter' || (e.key === ' ' && el.tagName === 'BUTTON'))) tick(pitch(el), 0.5);
  });

  // Moving between pages. A link to another of the site's own pages fetches that page and swaps it
  // in instead of loading a new document, so this script, and with it the awake audio engine,
  // carries on: every click after the first of a visit sounds instantly, and nothing waits for a
  // tick before navigating. Pages are fetched as soon as a link is pressed (or hovered for a
  // moment), so they're usually ready by the time the click lands. Back and forward, scroll
  // positions and #anchors behave as usual. Other sites, images, new-tab and modified
  // (cmd/ctrl/shift/alt) clicks navigate normally, and any failure falls back to a normal load.
  const pageKey = (url: URL) => url.origin + url.pathname + url.search;
  let shown = pageKey(new URL(location.href));
  const destination = (target: EventTarget | null) => {
    const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href, location.href);
    return /^https?:$/.test(url.protocol) ? url : undefined;
  };
  const samePage = (url: URL) => url.hash !== '' && pageKey(url) === shown;
  const local = (url: URL) => url.origin === location.origin && !url.searchParams.has('asset');

  type Page = { url: string; html: string };
  const pages = new Map<string, { at: number; page: Promise<Page | null> }>();
  const fetchPage = (url: URL) => {
    const k = pageKey(url);
    const hit = pages.get(k);
    if (hit && performance.now() - hit.at < 30000) return hit.page;
    const page: Promise<Page | null> = fetch(k, { headers: { Accept: 'text/html' }, credentials: 'same-origin' })
      .then(async res => {
        const final = new URL(res.url || k);
        if ((!res.ok && res.status !== 404) || !(res.headers.get('content-type') || '').includes('text/html')
          || final.origin !== location.origin) return null;
        const html = await res.text();
        return html.includes(`id="${mark}"`) ? { url: final.href, html } : null;
      })
      .catch(() => null);
    page.then(p => { if (!p && pages.get(k)?.page === page) pages.delete(k); });
    pages.set(k, { at: performance.now(), page });
    return page;
  };
  const prefetch = (target: EventTarget | null) => {
    const url = destination(target);
    if (url && local(url) && !samePage(url)) fetchPage(url);
  };
  document.addEventListener('pointerdown', e => prefetch(e.target), { passive: true });
  let hover: ReturnType<typeof setTimeout> | undefined;
  document.addEventListener('mouseover', e => {
    clearTimeout(hover);
    hover = setTimeout(() => prefetch(e.target), 65);
  }, { passive: true });

  // Scroll positions per history entry, for back, forward and reload. The browser can't restore
  // them for swapped pages, so once the site has navigated in place it takes over
  // (scrollRestoration = manual): positions are kept in memory and, shortly after each scroll,
  // in the history entry itself, which survives a reload.
  const positions = new Map<string, number>();
  const entry = (): string => history.state?.page || location.href;
  const remembered = (): number | undefined => positions.get(entry()) ?? history.state?.y;
  let manual = history.scrollRestoration === 'manual';
  let loading = false;
  let saving: ReturnType<typeof setTimeout> | undefined;
  addEventListener('scroll', () => {
    if (loading) return;
    positions.set(entry(), scrollY);
    clearTimeout(saving);
    saving = setTimeout(() => {
      if (manual && !loading) try { history.replaceState({ ...history.state, y: scrollY }, ''); } catch {}
    }, 200);
  }, { passive: true });
  // Images above the saved spot need their height before scrolling to it, or it lands short.
  // They're usually cached, so this takes a few milliseconds, and it never waits more than 300.
  const imagesReady = (container: ParentNode, base: URL) => {
    const images = Array.from(container.querySelectorAll('img'));
    images.forEach(img => img.setAttribute('loading', 'eager'));
    return Promise.race([
      Promise.all(images.map(img => {
        const copy = new Image();
        copy.src = new URL(img.getAttribute('src') || '', base).href;
        return copy.decode().catch(() => {});
      })),
      new Promise(resolve => setTimeout(resolve, 300)),
    ]);
  };
  const reloaded = history.state?.y;
  if (manual && typeof reloaded === 'number' && reloaded > 0) {
    document.addEventListener('DOMContentLoaded', async () => {
      await imagesReady(document.body, new URL(location.href));
      if (scrollY === 0 && !loading) scrollTo(0, reloaded);
    });
  }
  const runnable = (old: Element) => {
    const script = document.createElement('script');
    for (const attr of Array.from(old.attributes)) script.setAttribute(attr.name, attr.value);
    script.textContent = old.textContent;
    return script;
  };
  const anchor = (url: URL) => {
    if (url.hash.length < 2) return null;
    try { return document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch { return null; }
  };
  let navigation = 0;
  const show = async (url: URL, mode: 'push' | 'replace' | 'pop') => {
    const id = ++navigation;
    loading = true;
    const page = await fetchPage(url);
    if (id !== navigation) return;
    if (!page) return mode === 'pop' ? location.reload() : location.assign(url.href);
    const doc = new DOMParser().parseFromString(page.html, 'text/html');
    const next = new URL(page.url);
    next.hash = url.hash;
    const y = mode === 'pop' ? remembered() : undefined;
    if (y) {
      // Going back to a spot partway down.
      await imagesReady(doc.body, next);
      if (id !== navigation) return;
    }
    if (mode !== 'pop') {
      const here = scrollY;
      try { history.replaceState({ ...history.state, page: history.state?.page || Math.random().toString(36).slice(2), y: here }, ''); } catch {}
      positions.set(entry(), here);
      manual = true;
      history.scrollRestoration = 'manual';
      const state = { page: Math.random().toString(36).slice(2) };
      if (mode === 'push') history.pushState(state, '', next.href);
      else history.replaceState(state, '', next.href);
    } else if (next.href !== location.href) {
      history.replaceState(history.state, '', next.href);
    }
    shown = pageKey(next);

    // Swap in the new page's <head> (title, metadata, styles) and <body>, keeping this script.
    const scripts: Element[] = [];
    for (const el of Array.from(document.head.children)) if (el.id !== mark) el.remove();
    for (const el of Array.from(doc.head.children)) {
      if (el.id === mark) continue;
      document.head.append(el);
      if (el.tagName === 'SCRIPT') scripts.push(el);
    }
    document.body.replaceWith(doc.body);
    scripts.push(...Array.from(document.body.querySelectorAll('script')));
    const target = anchor(next);
    if (y !== undefined) scrollTo(0, y);
    else if (target) target.scrollIntoView();
    else scrollTo(0, 0);
    positions.set(entry(), scrollY);
    loading = false;
    // Scripts parsed from fetched HTML don't run, so swap in fresh copies (in page order) that do.
    for (const old of scripts) old.replaceWith(runnable(old));
    sync();
  };

  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = destination(e.target);
    if (!url || samePage(url)) return;
    if (local(url)) {
      e.preventDefault();
      show(url, pageKey(url) === shown ? 'replace' : 'push');
      return;
    }
    // A link that loads a new document would cut off its own click, so hold it until the tick has
    // played: usually a few milliseconds, never more than 250ms.
    const pending = lastTick && performance.now() - lastTick.at < 1000 ? lastTick : undefined;
    if (!pending) return;
    e.preventDefault();
    let gone = false;
    const go = () => { if (!gone) { gone = true; location.assign(url.href); } };
    pending.done.then(go);
    setTimeout(go, 250);
  });
  addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (pageKey(url) !== shown) return void show(url, 'pop');
    // Same page, different #anchor. Once scrolling is manual the browser leaves it alone.
    if (!manual) return;
    const y = remembered();
    const target = anchor(url);
    if (y !== undefined) scrollTo(0, y);
    else if (target) target.scrollIntoView();
  });

  document.addEventListener('click', e => {
    const target = e.target instanceof Element ? e.target : null;
    const button = target?.closest<HTMLElement>('.theme-picker button');
    if (!button) return close();
    const theme = button.dataset.theme!;
    if (button.getAttribute('aria-pressed') === 'true') {
      // On touch screens, tapping the current heart opens or closes the picker.
      if (!matchMedia('(hover: hover)').matches) button.closest('.theme-picker')!.classList.toggle('open');
      return;
    }
    root.dataset.theme = theme;
    try { localStorage.setItem(key, theme); } catch {}
    close();
    sync();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.addEventListener('DOMContentLoaded', sync);
}

const clientScript = `(${client.toString()})(${JSON.stringify(THEMES.map(t => t.id))},${JSON.stringify(DEFAULT)},${JSON.stringify(CLIENT_ID)})`
  .replaceAll('</script', '<\\/script');

// The <head> script tag for every page of the site.
export const clientTag = `<script id="${CLIENT_ID}">${clientScript}</script>`;

export function ThemePicker() {
  // On the client the head script has already applied the saved theme; on the server it is unknown until the script syncs.
  const current = typeof document === 'undefined' ? undefined : document.documentElement.dataset.theme || DEFAULT;
  return <div className="theme-picker" role="group" aria-label="Color theme">
    {THEMES.map(theme => <button key={theme.id} type="button" data-theme={theme.id} title={theme.label}
      aria-label={`${theme.label} theme`} aria-pressed={current === undefined ? undefined : current === theme.id} />)}
  </div>;
}
