// Shared with the Home step: keep /Home/theme.tsx and /Blog/theme.tsx identical.
export const THEMES = [
  { id: 'moss', label: 'Moss' },
  { id: 'sand', label: 'Sand' },
  { id: 'tide', label: 'Tide' },
  { id: 'clay', label: 'Clay' },
  { id: 'dusk', label: 'Dusk' },
] as const;

const DEFAULT = THEMES[0].id;

// Runs in the browser, inlined in <head> via clientScript. It applies the saved theme
// before first paint, handles picker clicks by delegation (so it works for both
// server-rendered and React markup), and plays short synthesized click sounds.
function client(ids: string[], fallback: string) {
  const root = document.documentElement;
  const key = 'theme';
  root.setAttribute('data-js', '');
  try {
    const saved = localStorage.getItem(key);
    if (saved && ids.includes(saved)) root.dataset.theme = saved;
  } catch {}

  const sync = () => {
    const current = root.dataset.theme || fallback;
    document.querySelectorAll<HTMLElement>('.theme-picker button')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === current)));
  };
  const close = () => document.querySelectorAll('.theme-picker.open').forEach(p => p.classList.remove('open'));

  // A short burst of filtered noise, like a small mechanical switch. Generated with
  // Web Audio, so there is nothing to download.
  //
  // Starting an audio engine is slow (noticeably so on iPhones), so the context is
  // created as soon as the page loads and woken by the first press, tap or key anywhere
  // on the page, not just on links. Browsers keep it suspended until a gesture, but
  // creating it early means the gesture only has to resume it.
  const Context: typeof AudioContext | undefined = window.AudioContext || (window as any).webkitAudioContext;
  let audio: AudioContext | undefined;
  let noise: AudioBuffer | undefined;
  const ensure = () => {
    if (!Context) return;
    try {
      if (!audio || audio.state === 'closed') {
        audio = new Context({ latencyHint: 'interactive' });
        noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.04), audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      return audio;
    } catch {}
  };
  // Wakes the engine. Outside a gesture the browser may refuse, which is harmless. Inside
  // one it also recovers from iPhone interruptions (calls, app switches); a context still
  // stuck as interrupted afterwards is dropped so the next gesture starts a fresh one.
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
  window.addEventListener('pageshow', () => wake(false));

  // The latest tick and a promise that resolves once it has finished playing, so link
  // clicks can wait for it before leaving the page.
  let lastTick: { at: number; done: Promise<void> } | undefined;
  const tick = (freq: number, volume: number) => {
    const ctx = ensure();
    if (!ctx || !noise) return;
    try {
      const start = ctx.currentTime;
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.025);
      source.connect(filter).connect(gain).connect(ctx.destination);
      lastTick = { at: performance.now(), done: new Promise(resolve => { source.onended = () => resolve(); }) };
      source.start(start);
      source.stop(start + 0.04);
    } catch {}
  };

  // One tick per click. Mouse and pen tick on press rather than on click (which fires on
  // release), so it lands with the finger. Touch ticks on lift instead, so starting a
  // scroll on a link stays silent.
  const clickable = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('a[href], .theme-picker button') : null;
  const pitch = (el: HTMLElement) =>
    el.matches('.theme-picker button') ? 2400 + 260 * Math.max(0, ids.indexOf(el.dataset.theme!)) : 1700;
  let pressed: HTMLElement | null = null;
  document.addEventListener('pointerdown', e => {
    const el = e.button === 0 ? clickable(e.target) : null;
    if (!el) return;
    if (e.pointerType === 'touch') pressed = el;
    else tick(pitch(el), 0.5);
  });
  document.addEventListener('pointerup', e => {
    const el = clickable(e.target);
    if (el && el === pressed) tick(pitch(el), 0.5);
    pressed = null;
  });
  document.addEventListener('pointercancel', () => { pressed = null; });
  document.addEventListener('keydown', e => {
    const el = clickable(document.activeElement);
    if (el && !e.repeat && (e.key === 'Enter' || (e.key === ' ' && el.tagName === 'BUTTON'))) tick(pitch(el), 0.5);
  });

  // A link that leaves the page would cut off its own click, so hold the navigation until
  // the tick has played: usually a few milliseconds, never more than 250ms. New-tab,
  // modified (cmd/ctrl/shift/alt) and same-page #hash clicks are left alone.
  document.addEventListener('click', e => {
    const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href, location.href);
    if (!/^https?:$/.test(url.protocol)) return;
    if (url.hash && url.href.split('#')[0] === location.href.split('#')[0]) return;
    const pending = lastTick && performance.now() - lastTick.at < 1000 ? lastTick : undefined;
    if (!pending) return;
    e.preventDefault();
    let gone = false;
    const go = () => { if (!gone) { gone = true; location.assign(url.href); } };
    pending.done.then(go);
    setTimeout(go, 250);
  });

  document.addEventListener('click', e => {
    const target = e.target instanceof Element ? e.target : null;
    const button = target?.closest<HTMLElement>('.theme-picker button');
    if (!button) return close();
    const theme = button.dataset.theme!;
    if (button.getAttribute('aria-pressed') === 'true') {
      // On touch screens, tapping the current dot opens or closes the picker.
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

export const clientScript = `(${client.toString()})(${JSON.stringify(THEMES.map(t => t.id))},${JSON.stringify(DEFAULT)})`
  .replaceAll('</script', '<\\/script');

export function ThemePicker() {
  // On the client the head script has already applied the saved theme; on the server it is unknown until the script syncs.
  const current = typeof document === 'undefined' ? undefined : document.documentElement.dataset.theme || DEFAULT;
  return <div className="theme-picker" role="group" aria-label="Color theme">
    {THEMES.map(theme => <button key={theme.id} type="button" data-theme={theme.id} title={theme.label}
      aria-label={`${theme.label} theme`} aria-pressed={current === undefined ? undefined : current === theme.id} />)}
  </div>;
}
