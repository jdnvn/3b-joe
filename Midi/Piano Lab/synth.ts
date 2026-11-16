import { audioCtx, master } from "./audio";

/** Tiny WebAudio synth with a few selectable sounds. */
type PartialSpec = [OscillatorType, number, number];

export type Preset = {
  id: string;
  name: string;
  blurb: string;
  partials: PartialSpec[];
  attack: number;
  /** Level the note falls to while held, as a fraction of peak. */
  hold: number;
  /** Seconds to fall to `hold`. Long values mean the note sustains. */
  decay: number;
  release: number;
  /** Lowpass cutoff in Hz, or null for no filter. */
  cutoff: number | null;
  gain: number;
};

export const PRESETS: Preset[] = [
  {
    id: "epiano",
    name: "Electric piano",
    blurb: "Soft and round. The all-rounder.",
    partials: [["triangle", 1, 1], ["sine", 2, 0.35], ["sine", 3.01, 0.12]],
    attack: 0.008,
    hold: 0.35,
    decay: 0.35,
    release: 0.25,
    cutoff: null,
    gain: 0.22,
  },
  {
    id: "bright",
    name: "Bright piano",
    blurb: "Crisper hit, quicker fade. Good for hearing your timing.",
    partials: [["triangle", 1, 1], ["sawtooth", 2, 0.16], ["sine", 4.02, 0.1]],
    attack: 0.003,
    hold: 0.18,
    decay: 0.5,
    release: 0.18,
    cutoff: 4200,
    gain: 0.2,
  },
  {
    id: "organ",
    name: "Organ",
    blurb: "Holds forever while your fingers stay down. Best for chords.",
    partials: [["sine", 1, 1], ["sine", 2, 0.5], ["sine", 3, 0.28], ["sine", 4, 0.16]],
    attack: 0.02,
    hold: 0.95,
    decay: 0.1,
    release: 0.12,
    cutoff: null,
    gain: 0.16,
  },
  {
    id: "pad",
    name: "Dreamy pad",
    blurb: "Fades in slowly and hangs in the air.",
    partials: [["sine", 1, 1], ["triangle", 1.005, 0.6], ["sine", 2, 0.22]],
    attack: 0.3,
    hold: 0.85,
    decay: 0.6,
    release: 1.4,
    cutoff: 2200,
    gain: 0.2,
  },
  {
    id: "smoky",
    name: "Smoky keys",
    blurb: "Warm and dark, jazz-club flavoured.",
    partials: [["sine", 1, 1], ["sine", 2.01, 0.22], ["triangle", 0.5, 0.3]],
    attack: 0.012,
    hold: 0.3,
    decay: 0.45,
    release: 0.4,
    cutoff: 1600,
    gain: 0.26,
  },
  {
    id: "music-box",
    name: "Music box",
    blurb: "Plinky and bell-like. Fades fast, so play melodies.",
    partials: [["sine", 1, 1], ["sine", 3, 0.3], ["sine", 5.4, 0.16]],
    attack: 0.002,
    hold: 0.02,
    decay: 0.8,
    release: 0.3,
    cutoff: null,
    gain: 0.24,
  },
  {
    id: "pluck",
    name: "Plucked string",
    blurb: "The closest thing here to a guitar.",
    partials: [["sawtooth", 1, 0.7], ["triangle", 1, 0.5], ["sine", 2, 0.2]],
    attack: 0.004,
    hold: 0.06,
    decay: 0.45,
    release: 0.22,
    cutoff: 2600,
    gain: 0.2,
  },
];

export class Synth {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private voices = new Map<number, { osc: OscillatorNode[]; gain: GainNode }>();
  private preset: Preset = PRESETS[0];

  private ensure(): AudioContext {
    const ctx = audioCtx();
    if (!this.ctx) {
      this.ctx = ctx;
      const bus = ctx.createGain();
      bus.gain.value = this.preset.gain;
      bus.connect(master());
      this.bus = bus;
    }
    return ctx;
  }

  unlock() {
    this.ensure();
  }

  setPreset(id: string) {
    const next = PRESETS.find((p) => p.id === id);
    if (!next) return;
    this.preset = next;
    if (this.bus && this.ctx) {
      this.bus.gain.setTargetAtTime(next.gain, this.ctx.currentTime, 0.05);
    }
  }

  noteOn(midi: number, velocity = 96) {
    const ctx = this.ensure();
    if (this.voices.has(midi)) this.noteOff(midi);
    const p = this.preset;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const gain = ctx.createGain();
    const peak = Math.min(0.9, (velocity / 127) ** 1.4 + 0.05);
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(peak, t + p.attack);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(peak * p.hold, 0.0001),
      t + p.attack + p.decay,
    );

    let tail: AudioNode = gain;
    if (p.cutoff !== null) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      // Track the pitch so high keys aren't dulled as hard as low ones.
      filter.frequency.value = Math.min(12000, p.cutoff + freq * 2);
      filter.Q.value = 0.7;
      gain.connect(filter);
      tail = filter;
    }
    tail.connect(this.bus!);

    const osc = p.partials.map(([type, mult, level]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(gain);
      o.start(t);
      return o;
    });
    this.voices.set(midi, { osc, gain });
  }

  noteOff(midi: number) {
    const voice = this.voices.get(midi);
    if (!voice || !this.ctx) return;
    this.voices.delete(midi);
    const release = this.preset.release;
    const t = this.ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(t);
    voice.gain.gain.setValueAtTime(Math.max(voice.gain.gain.value, 0.0001), t);
    voice.gain.gain.exponentialRampToValueAtTime(0.0001, t + release);
    voice.osc.forEach((o) => o.stop(t + release + 0.05));
  }

  /** Play a block chord for auditioning. */
  strike(notes: number[], ms = 900) {
    notes.forEach((n, i) => setTimeout(() => this.noteOn(n, 92), i * 12));
    setTimeout(() => notes.forEach((n) => this.noteOff(n)), ms);
  }
}

export const synth = new Synth();
