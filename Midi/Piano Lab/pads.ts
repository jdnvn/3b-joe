import { VOICES, type VoiceId } from "./drums";

/**
 * Which MIDI note each hardware pad sends. An MPK Mini's pads differ by model
 * and bank, so both common layouts are mapped out of the box and any pad that
 * doesn't match can be relearned in the UI.
 */
export type PadMap = Record<number, VoiceId>;

const LAYOUT: VoiceId[] = ["kick", "snare", "clap", "hat", "openhat", "rim", "tom", "ride"];

export const DEFAULT_PAD_MAP: PadMap = (() => {
  const map: PadMap = {};
  [36, 48].forEach((base) => {
    LAYOUT.forEach((voice, i) => {
      map[base + i] = voice;
    });
  });
  return map;
})();

const STORAGE_KEY = "piano-lab-pads";

export function loadPadMap(): PadMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PAD_MAP };
    const parsed = JSON.parse(raw) as Record<string, string>;
    const valid = new Set(VOICES.map((v) => v.id));
    const map: PadMap = {};
    for (const [note, voice] of Object.entries(parsed)) {
      if (valid.has(voice as VoiceId)) map[Number(note)] = voice as VoiceId;
    }
    return Object.keys(map).length > 0 ? map : { ...DEFAULT_PAD_MAP };
  } catch {
    return { ...DEFAULT_PAD_MAP };
  }
}

export function savePadMap(map: PadMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Private browsing blocks storage; the map still works for this session.
  }
}

/** Point one drum at a MIDI note, clearing whichever note used to trigger it. */
export function assignPad(map: PadMap, note: number, voice: VoiceId): PadMap {
  const next: PadMap = {};
  for (const [n, v] of Object.entries(map)) {
    if (v !== voice) next[Number(n)] = v;
  }
  next[note] = voice;
  return next;
}

export function noteForVoice(map: PadMap, voice: VoiceId): number | null {
  const found = Object.entries(map).find(([, v]) => v === voice);
  return found ? Number(found[0]) : null;
}
