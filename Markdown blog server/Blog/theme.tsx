// Shared with the Home step: keep /Home/theme.tsx and /Blog/theme.tsx identical.
import { SCENES } from './scenes';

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
// markup), plays short synthesized click sounds, moves between the site's pages in place, and
// shows a little ASCII scene in the corner.
function client(ids: string[], fallback: string, mark: string, scenes: typeof SCENES) {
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
  // Light or dark: follows the system unless the visitor has clicked the current heart, which flips it
  // and saves the choice (data-mode on <html>; see themes.css).
  const modeKey = 'mode';
  try {
    const mode = localStorage.getItem(modeKey);
    if (mode === 'light' || mode === 'dark') root.dataset.mode = mode;
  } catch {}
  // `mode` undefined means "follow the system" (nothing saved).
  const applyMode = (mode: string | undefined) => {
    if (mode) root.dataset.mode = mode;
    else delete root.dataset.mode;
    try { mode ? localStorage.setItem(modeKey, mode) : localStorage.removeItem(modeKey); } catch {}
  };
  // The flip starts the moment the heart is pressed (see the picker handlers at the bottom), with
  // nothing in between: the new look grows out of the clicked heart, heart-shaped, over the old
  // one, already large on the first frame (see themes.css). Browsers without View Transitions, or
  // visitors who ask for reduced motion, get an instant switch with no color fade.
  // The latest flip is remembered for a moment so a double click can take it back (see `unflip`).
  let flip: { prev: string | undefined; at: number; cancelled: boolean; button: Element; transition?: any } | undefined;
  const toggleMode = (from: Element): Promise<unknown> => {
    const prev = root.dataset.mode;
    const dark = prev ? prev === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    const current: NonNullable<typeof flip> = { prev, at: performance.now(), cancelled: false, button: from };
    flip = current;
    const update = () => { if (!current.cancelled) applyMode(next); };
    const doc = document as any;
    root.classList.add('mode-switch');
    if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      update();
      // Keep the body's color fade off until the new colors have painted.
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('mode-switch')));
      return Promise.resolve();
    }
    const box = from.getBoundingClientRect();
    root.style.setProperty('--vt-x', `${box.left + box.width / 2}px`);
    root.style.setProperty('--vt-y', `${box.top + box.height / 2}px`);
    const transition = doc.startViewTransition(update);
    current.transition = transition;
    return transition.finished.finally(() => { if (flip === current || !flip) root.classList.remove('mode-switch'); });
  };
  // A second press right after a flip is a double click, which changes the shape instead: put the
  // mode back as it was and drop the reveal on the spot, so the page doesn't end up flipped.
  const unflip = () => {
    const last = flip;
    flip = undefined;
    if (!last) return;
    last.cancelled = true;
    applyMode(last.prev);
    try { last.transition?.skipTransition(); } catch {}
  };

  // Easter egg: double-clicking the current heart cycles the picker's shape (which the light/dark
  // reveal also uses, via --heart). A few holidays bring their own shape for the day or season;
  // a shape picked by hand sticks until the next holiday comes around (or ends).
  // Shapes are Phosphor Icons (https://phosphoricons.com, MIT license), on their 256×256 grid:
  // the fill weight, except the snowflake and waves, whose fill versions are cut out of a solid
  // circle or square, so they use the bold weight instead.
  const p = (d: string) => `<path d='${d}'/>`;
  const SHAPES: Record<string, string> = {
    heart: p('M240,102c0,70-103.79,126.66-108.21,129a8,8,0,0,1-7.58,0C119.79,228.66,16,172,16,102A62.07,62.07,0,0,1,78,40c20.65,0,38.73,8.88,50,23.89C139.27,48.88,157.35,40,178,40A62.07,62.07,0,0,1,240,102Z'),
    star: p('M234.29,114.85l-45,38.83L203,211.75a16.4,16.4,0,0,1-24.5,17.82L128,198.49,77.47,229.57A16.4,16.4,0,0,1,53,211.75l13.76-58.07-45-38.83A16.46,16.46,0,0,1,31.08,86l59-4.76,22.76-55.08a16.36,16.36,0,0,1,30.27,0l22.75,55.08,59,4.76a16.46,16.46,0,0,1,9.37,28.86Z'),
    sparkle: p('M208,144a15.78,15.78,0,0,1-10.42,14.94L146,178l-19,51.62a15.92,15.92,0,0,1-29.88,0L78,178l-51.62-19a15.92,15.92,0,0,1,0-29.88L78,110l19-51.62a15.92,15.92,0,0,1,29.88,0L146,110l51.62,19A15.78,15.78,0,0,1,208,144ZM152,48h16V64a8,8,0,0,0,16,0V48h16a8,8,0,0,0,0-16H184V16a8,8,0,0,0-16,0V32H152a8,8,0,0,0,0,16Zm88,32h-8V72a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0V96h8a8,8,0,0,0,0-16Z'),
    flower: p('M210.35,129.36c-.81-.47-1.7-.92-2.62-1.36.92-.44,1.81-.89,2.62-1.36a40,40,0,1,0-40-69.28c-.81.47-1.65,1-2.48,1.59.08-1,.13-2,.13-3a40,40,0,0,0-80,0c0,.94,0,1.94.13,3-.83-.57-1.67-1.12-2.48-1.59a40,40,0,1,0-40,69.28c.81.47,1.7.92,2.62,1.36-.92.44-1.81.89-2.62,1.36a40,40,0,1,0,40,69.28c.81-.47,1.65-1,2.48-1.59-.08,1-.13,2-.13,2.95a40,40,0,0,0,80,0c0-.94-.05-1.94-.13-2.95.83.57,1.67,1.12,2.48,1.59A39.79,39.79,0,0,0,190.29,204a40.43,40.43,0,0,0,10.42-1.38,40,40,0,0,0,9.64-73.28ZM128,156a28,28,0,1,1,28-28A28,28,0,0,1,128,156Z'),
    clover: p('M228,120c0,22.63-6,36.72-17.93,41.87a27.3,27.3,0,0,1-11,2.13,41.75,41.75,0,0,1-8.4-.93,4.05,4.05,0,0,1-2.52-1.64,368.49,368.49,0,0,0-47.75-55.26,8,8,0,0,0-11,11.62c14.84,13.91,64.13,63.49,78.32,120.27a8,8,0,0,1-5.82,9.7A8.13,8.13,0,0,1,200,248a8,8,0,0,1-7.75-6.06c-4.12-16.47-11.65-32.48-20.46-47.09a25.85,25.85,0,0,1-1.9,7.21C164.72,214,150.63,220,128,220s-36.72-6-41.88-17.94c-5.45-12.58-.39-30.82,15-54.21.68-1,1.36-2,2-3l-3,2C82.84,158.27,68.35,164,56.89,164a27.3,27.3,0,0,1-11-2.13C34,156.72,28,142.63,28,120s6-36.72,17.93-41.88c12.59-5.45,30.83-.39,54.22,15l3,2q-1-1.5-2-3c-15.41-23.39-20.47-41.63-15-54.22C91.28,26,105.37,20,128,20s36.72,6,41.88,17.93c5.45,12.59.39,30.83-15,54.22q-1,1.53-2,3l3-2c23.39-15.41,41.63-20.47,54.22-15C222,83.28,228,97.37,228,120Z'),
    leaf: p('M223.45,40.07a8,8,0,0,0-7.52-7.52C139.8,28.08,78.82,51,52.82,94a87.09,87.09,0,0,0-12.76,49A101.72,101.72,0,0,0,46.7,175.2a4,4,0,0,0,6.61,1.43l85-86.3a8,8,0,0,1,11.32,11.32L56.74,195.94,42.55,210.13a8.2,8.2,0,0,0-.6,11.1,8,8,0,0,0,11.71.43l16.79-16.79c14.14,6.84,28.41,10.57,42.56,11.07q1.67.06,3.33.06A86.93,86.93,0,0,0,162,203.18C205,177.18,227.93,116.21,223.45,40.07Z'),
    wave: p('M225.24,174.74a12,12,0,0,1-1.58,16.89C205.49,206.71,189.06,212,174.15,212c-19.76,0-36.86-9.29-51.88-17.44-25.06-13.62-44.86-24.37-74.61.3a12,12,0,1,1-15.32-18.48c42.25-35,75-17.23,101.39-2.92,25.06,13.61,44.86,24.37,74.61-.3A12,12,0,0,1,225.24,174.74Zm-16.9-57.59c-29.75,24.67-49.55,13.91-74.61.3-26.35-14.3-59.14-32.11-101.39,2.92a12,12,0,0,0,15.32,18.48c29.75-24.67,49.55-13.92,74.61-.3,15,8.15,32.12,17.44,51.88,17.44,14.91,0,31.34-5.29,49.51-20.36a12,12,0,0,0-15.32-18.48ZM47.66,82.84c29.75-24.67,49.55-13.92,74.61-.3,15,8.15,32.12,17.44,51.88,17.44,14.91,0,31.34-5.29,49.51-20.36a12,12,0,0,0-15.32-18.48c-29.75,24.67-49.55,13.92-74.61.3-26.35-14.3-59.14-32.11-101.39,2.93A12,12,0,1,0,47.66,82.84Z'),
    egg: p('M216,152a88,88,0,0,1-176,0c0-30.77,10.7-64.46,29.34-92.44C87.53,32.29,109.46,16,128,16s40.47,16.29,58.66,43.56C205.3,87.54,216,121.23,216,152Z'),
    ghost: p('M128,24a96.11,96.11,0,0,0-96,96v96a8,8,0,0,0,13.07,6.19l24.26-19.85L93.6,222.19a8,8,0,0,0,10.13,0L128,202.34l24.27,19.85a8,8,0,0,0,10.13,0l24.27-19.85,24.26,19.85A8,8,0,0,0,224,216V120A96.11,96.11,0,0,0,128,24ZM100,128a12,12,0,1,1,12-12A12,12,0,0,1,100,128Zm56,0a12,12,0,1,1,12-12A12,12,0,0,1,156,128Z'),
    snowflake: p('M227.65,149.14a12,12,0,0,1-8.79,14.51l-20.67,5.08,5.4,20.16a12,12,0,0,1-23.18,6.22l-7.29-27.2L140,148.78V187l20.48,20.48a12,12,0,0,1-17,17L128,209l-15.51,15.52a12,12,0,0,1-17-17L116,187V148.78L82.88,167.91l-7.29,27.2a12,12,0,0,1-23.18-6.22l5.4-20.16-20.67-5.08a12,12,0,1,1,5.72-23.3l27.89,6.85L104,128,70.75,108.8l-27.89,6.85A11.8,11.8,0,0,1,40,116a12,12,0,0,1-2.85-23.65l20.67-5.08-5.4-20.16a12,12,0,0,1,23.18-6.22l7.29,27.2L116,107.21V69L95.52,48.48a12,12,0,0,1,17-17L128,47l15.51-15.52a12,12,0,1,1,17,17L140,69v38.24l33.12-19.12,7.29-27.2a12,12,0,0,1,23.18,6.22l-5.4,20.16,20.67,5.08A12,12,0,0,1,216,116a11.8,11.8,0,0,1-2.87-.35l-27.89-6.85L152,128l33.25,19.2,27.89-6.85A12,12,0,0,1,227.65,149.14Z'),
    confetti: p('M111.49,52.63a15.8,15.8,0,0,0-26,5.77L33,202.78A15.83,15.83,0,0,0,47.76,224a16,16,0,0,0,5.46-1l144.37-52.5a15.8,15.8,0,0,0,5.78-26ZM65.14,161.13l19.2-52.79,63.32,63.32-52.8,19.2ZM160,72a37.8,37.8,0,0,1,3.84-15.58C169.14,45.83,179.14,40,192,40c6.7,0,11-2.29,13.65-7.21A22,22,0,0,0,208,23.94,8,8,0,0,1,224,24c0,12.86-8.52,32-32,32-6.7,0-11,2.29-13.65,7.21A22,22,0,0,0,176,72.06,8,8,0,0,1,160,72ZM136,40V16a8,8,0,0,1,16,0V40a8,8,0,0,1-16,0Zm101.66,82.34a8,8,0,1,1-11.32,11.31l-16-16a8,8,0,0,1,11.32-11.32Zm4.87-42.75-24,8a8,8,0,0,1-5.06-15.18l24-8a8,8,0,0,1,5.06,15.18Z'),
    circle: p('M232,128A104,104,0,1,1,128,24,104.13,104.13,0,0,1,232,128Z'),
  };
  // The light/dark reveal grows the shape from the clicked heart's center, so that area has to be
  // solidly inside the shape, with no gaps that would leave the old look stuck until the very end.
  // Shapes with holes, cut-outs or thin strokes get a solid core under them for the reveal only.
  const CORE = "<circle cx='128' cy='128' r='64'/>";
  const NEEDS_CORE = ['sparkle', 'flower', 'leaf', 'wave', 'snowflake', 'confetti'];
  const CYCLE = Object.keys(SHAPES);
  // Holidays, by the visitor's local date: New Year's Day, Easter week, St. Patrick's Day, the
  // Fourth of July, Halloween week, Thanksgiving week (US) and all of December.
  const today = new Date(), year = today.getFullYear(), month = today.getMonth() + 1, day = today.getDate();
  const at = (m: number, d: number) => new Date(year, m - 1, d).getTime();
  const now = at(month, day), DAY = 86400000;
  const easter = (() => {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return at(Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
  })();
  const thanksgiving = at(11, 1 + ((11 - new Date(year, 10, 1).getDay()) % 7) + 21);
  const season = month === 1 && day === 1 ? 'confetti'
    : now >= easter - 6 * DAY && now <= easter ? 'egg'
    : month === 3 && day === 17 ? 'clover'
    : month === 7 && day === 4 ? 'star'
    : month === 10 && day >= 24 ? 'ghost'
    : now >= thanksgiving - 3 * DAY && now <= thanksgiving + 3 * DAY ? 'leaf'
    : month === 12 ? 'snowflake' : '';
  const shapeKey = 'shape';
  let shape = season || 'heart';
  try {
    const saved = JSON.parse(localStorage.getItem(shapeKey) || 'null');
    if (saved && SHAPES[saved.shape] && saved.season === season) shape = saved.shape;
  } catch {}
  const applyShape = () => {
    root.dataset.shape = shape;
    const url = (body: string) =>
      `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'>${body}</svg>`)}")`;
    root.style.setProperty('--heart', url(SHAPES[shape]));
    root.style.setProperty('--reveal', url((NEEDS_CORE.includes(shape) ? CORE : '') + SHAPES[shape]));
  };
  applyShape();
  const cycleShape = () => {
    shape = CYCLE[(CYCLE.indexOf(shape) + 1) % CYCLE.length];
    try { localStorage.setItem(shapeKey, JSON.stringify({ shape, season })); } catch {}
    applyShape();
  };
  // How soon a second press on the current heart has to follow a flip to count as a double click.
  const DOUBLE = 300;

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

  // A little ASCII scene (see scenes.ts) in the bottom-right corner, chosen at random for each
  // visit, never the same as the last visit's. It's added once the page has loaded and moved into
  // each page swapped in below, so it stays put while moving around the site. It starts still;
  // clicking it sets it moving slowly: every 1.2 seconds the next frame shows, stars twinkle and
  // water lines drift a character sideways, and nothing runs while the tab is hidden.
  // It's decoration, so it's hidden from screen readers.
  const sceneKey = 'scene';
  let lastScene = '';
  try { lastScene = localStorage.getItem(sceneKey) || ''; } catch {}
  const fresh = scenes.filter(s => s.name !== lastScene);
  const scene = fresh[Math.floor(Math.random() * fresh.length)] || scenes[0];
  try { localStorage.setItem(sceneKey, scene.name); } catch {}
  const scenery = document.createElement('div');
  scenery.className = 'scenery';
  scenery.dataset.scene = scene.name;
  scenery.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('pre');
  scenery.append(canvas);
  // The fade-in plays once; moving the element into a swapped-in page would otherwise restart it.
  scenery.addEventListener('animationend', () => scenery.classList.add('settled'), { once: true });
  // Every frame padded to the same width, so the right-anchored picture never shifts between frames.
  const sceneLines = scene.frames.map(f => f.split('\n'));
  const sceneWidth = Math.max(...sceneLines.flat().map(l => l.length));
  const frames = sceneLines.map(lines => lines.map(l => l.padEnd(sceneWidth)));
  const isWater = /^[~ ]*~[~ ]*$/;
  const escapeArt = (text: string) => text.replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;');
  let sceneStep = 0;
  const drawScene = () => {
    let waterLine = 0;
    canvas.innerHTML = frames[sceneStep % frames.length].map(line => {
      if (isWater.test(line.trimEnd())) {
        const n = line.length;
        const by = (((waterLine++ % 2 ? -sceneStep : sceneStep) % n) + n) % n;
        return line.slice(n - by) + line.slice(0, n - by);
      }
      return escapeArt(line).replace(/\*/g, () => {
        const r = sceneStep ? Math.random() : 1;
        return `<b>${r < 0.1 ? '+' : r < 0.18 ? '.' : '*'}</b>`;
      });
    }).join('\n');
  };
  drawScene();
  // Still until clicked: a click (or tap) on the picture sets it moving, another lets it rest
  // again. Visitors who ask for reduced motion always get the still picture.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sceneTimer: ReturnType<typeof setInterval> | undefined;
  canvas.addEventListener('click', () => {
    if (sceneTimer) {
      clearInterval(sceneTimer);
      sceneTimer = undefined;
      return;
    }
    if (still) return;
    sceneStep++;
    drawScene();
    sceneTimer = setInterval(() => { if (!document.hidden) { sceneStep++; drawScene(); } }, 1200);
  });
  const placeScenery = () => { if (document.body && scenery.parentNode !== document.body) document.body.append(scenery); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', placeScenery);
  else placeScenery();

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
    placeScenery();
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

  const choose = (button: HTMLElement) => {
    const theme = button.dataset.theme!;
    if (button.getAttribute('aria-pressed') === 'true') {
      // The current heart flips light/dark. On touch screens the first tap opens the picker instead
      // (there's no hover), and tapping the current heart again while it's open flips the mode.
      const picker = button.closest('.theme-picker')!;
      if (!matchMedia('(hover: hover)').matches && !picker.classList.contains('open')) return void picker.classList.add('open');
      // The second press of a double click: undo the flip the first one started, change the shape.
      if (flip && performance.now() - flip.at < DOUBLE) {
        unflip();
        cycleShape();
        return;
      }
      // Keep the hearts out while the mode switches: the transition briefly takes hover away from
      // the page, which would otherwise collapse them. With a mouse they close once it moves off
      // the picker (hover can read stale right after a transition, so this watches real movement).
      const held = !picker.classList.contains('open');
      if (held) picker.classList.add('open');
      toggleMode(button).catch(() => {}).then(() => {
        if (!held || !matchMedia('(hover: hover)').matches) return;
        const off = (ev: PointerEvent) => {
          if (ev.target instanceof Node && picker.contains(ev.target)) return;
          picker.classList.remove('open');
          document.removeEventListener('pointermove', off);
        };
        document.addEventListener('pointermove', off, { passive: true });
      });
      return;
    }
    root.dataset.theme = theme;
    try { localStorage.setItem(key, theme); } catch {}
    close();
    sync();
  };
  // With a mouse or pen the picker acts on the press, together with its tick, rather than on
  // release; the click that follows is then ignored. Touch (where a press may start a scroll) and
  // the keyboard go through the click.
  // While the reveal runs, the browser sends presses to the page rather than to the heart under
  // them, so a press on the spot of a heart that was just flipped still counts as pressing it.
  const heartAt = (e: MouseEvent) => {
    const hit = e.target instanceof Element ? e.target.closest<HTMLElement>('.theme-picker button') : null;
    if (hit || !flip || performance.now() - flip.at >= DOUBLE || !flip.button.isConnected) return hit;
    const box = flip.button.getBoundingClientRect();
    const inside = e.clientX >= box.left - 4 && e.clientX <= box.right + 4 && e.clientY >= box.top - 4 && e.clientY <= box.bottom + 4;
    return inside ? flip.button as HTMLElement : null;
  };
  let pressed: HTMLElement | undefined;
  document.addEventListener('pointerdown', e => {
    pressed = undefined;
    if (e.pointerType === 'touch' || e.button !== 0 || !matchMedia('(hover: hover)').matches) return;
    const button = heartAt(e);
    if (!button) return;
    pressed = button;
    choose(button);
  });
  document.addEventListener('click', e => {
    const handled = pressed;
    pressed = undefined;
    const button = e.detail > 0 ? heartAt(e) : (e.target instanceof Element ? e.target.closest<HTMLElement>('.theme-picker button') : null);
    if (!button) return handled ? undefined : close();
    if (handled === button && e.detail > 0) return;
    choose(button);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  document.addEventListener('DOMContentLoaded', sync);
}

const clientScript = `(${client.toString()})(${JSON.stringify(THEMES.map(t => t.id))},${JSON.stringify(DEFAULT)},${JSON.stringify(CLIENT_ID)},${JSON.stringify(SCENES).replaceAll('<', '\\u003c')})`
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
