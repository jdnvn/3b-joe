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
  let audio: AudioContext | undefined;
  let noise: AudioBuffer | undefined;
  const tick = (freq: number, volume: number) => {
    try {
      const Context = window.AudioContext || (window as any).webkitAudioContext;
      if (!Context) return;
      audio ??= new Context({ latencyHint: 'interactive' }) as AudioContext;
      if (audio.state === 'suspended') audio.resume();
      if (!noise) {
        noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.04), audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const start = audio.currentTime;
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.025);
      source.connect(filter).connect(gain).connect(audio.destination);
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
