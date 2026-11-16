import { audioCtx, master, noiseBuffer } from "./audio";

export type VoiceId =
  | "kick"
  | "snare"
  | "clap"
  | "hat"
  | "openhat"
  | "rim"
  | "tom"
  | "ride";

export type Voice = { id: VoiceId; name: string; hint: string; key: string };

/** Rows of the sequencer, top to bottom. */
export const VOICES: Voice[] = [
  { id: "ride", name: "Ride", hint: "Shimmer that keeps time", key: "," },
  { id: "openhat", name: "Open hat", hint: "Sizzle, leaves the door open", key: "m" },
  { id: "hat", name: "Hi-hat", hint: "The tick between the hits", key: "n" },
  { id: "rim", name: "Rim", hint: "Dry click, good on the off-beat", key: "b" },
  { id: "tom", name: "Tom", hint: "Low thud for fills", key: "v" },
  { id: "clap", name: "Clap", hint: "Layer it on the snare", key: "c" },
  { id: "snare", name: "Snare", hint: "The backbeat — beats 2 and 4", key: "x" },
  { id: "kick", name: "Kick", hint: "The heartbeat, usually beat 1", key: "z" },
];

export const STEPS = 16;

export type Pattern = Record<VoiceId, boolean[]>;

const empty = (): Pattern =>
  VOICES.reduce((acc, v) => {
    acc[v.id] = Array(STEPS).fill(false);
    return acc;
  }, {} as Pattern);

/** `x` marks a hit; any other character is a rest. Sixteen characters per row. */
function pattern(rows: Partial<Record<VoiceId, string>>): Pattern {
  const p = empty();
  for (const [id, row] of Object.entries(rows)) {
    p[id as VoiceId] = Array.from({ length: STEPS }, (_, i) => row![i] === "x");
  }
  return p;
}

export type Groove = {
  id: string;
  name: string;
  blurb: string;
  bpm: number;
  /** 0 = dead straight, 0.5 = heavily swung. */
  swing: number;
  pattern: Pattern;
};

export const GROOVES: Groove[] = [
  {
    id: "boom-bap",
    name: "Boom bap",
    blurb: "Head-nod hip-hop. Sits behind almost anything.",
    bpm: 88,
    swing: 0.18,
    pattern: pattern({
      kick: "x......x..x.....",
      snare: "....x.......x...",
      hat: "x.x.x.x.x.x.x.x.",
    }),
  },
  {
    id: "four-floor",
    name: "Four on the floor",
    blurb: "Kick on every beat. Dance music, no thinking required.",
    bpm: 120,
    swing: 0,
    pattern: pattern({
      kick: "x...x...x...x...",
      clap: "....x.......x...",
      hat: "..x...x...x...x.",
      openhat: "......x.......x.",
    }),
  },
  {
    id: "half-time",
    name: "Half-time",
    blurb: "Slow and heavy. Makes everything sound bigger.",
    bpm: 76,
    swing: 0,
    pattern: pattern({
      kick: "x.........x.....",
      snare: "........x.......",
      hat: "x...x...x...x...",
    }),
  },
  {
    id: "jazz-swing",
    name: "Jazz swing",
    blurb: "Loose ride pattern. Pairs with the smoky chords.",
    bpm: 132,
    swing: 0.35,
    pattern: pattern({
      ride: "x.xxx.xxx.xxx.xx",
      snare: "....x.......x...",
      kick: "x.......x.......",
    }),
  },
  {
    id: "funk",
    name: "Funk",
    blurb: "Busy and syncopated. Leave gaps in your playing.",
    bpm: 102,
    swing: 0.12,
    pattern: pattern({
      kick: "x.....x.x.....x.",
      snare: "....x.......x...",
      hat: "x.xxx.xxx.xxx.xx",
      rim: "..x.......x.....",
    }),
  },
  {
    id: "ballad",
    name: "Ballad",
    blurb: "Sparse and gentle. Room for the sad chords to breathe.",
    bpm: 68,
    swing: 0,
    pattern: pattern({
      kick: "x.......x.......",
      snare: "....x.......x...",
      ride: "x...x...x...x...",
    }),
  },
  {
    id: "trap",
    name: "Rattly trap",
    blurb: "Skittering hats over a slow kick.",
    bpm: 72,
    swing: 0,
    pattern: pattern({
      kick: "x.......x...x...",
      clap: "....x.......x...",
      hat: "xxxxxxxxxxxxxxxx",
      openhat: "..........x.....",
    }),
  },
  {
    id: "cinematic",
    name: "Big and slow",
    blurb: "Toms and no hats. Trailer drums.",
    bpm: 84,
    swing: 0,
    pattern: pattern({
      kick: "x...x...x...x...",
      tom: "........x...x.x.",
      clap: "............x...",
    }),
  },
];

/** The groove that suits each vibe from the chords panel. */
export const GROOVE_FOR_VIBE: Record<string, string> = {
  "smoky-jazz": "jazz-swing",
  dreamy: "ballad",
  "sad-pretty": "ballad",
  gospel: "funk",
  "neo-soul": "boom-bap",
  lofi: "boom-bap",
  cinematic: "cinematic",
  tense: "half-time",
};

function hit(id: VoiceId, at: number, gain: number) {
  const ctx = audioCtx();
  const out = ctx.createGain();
  out.connect(master());

  const noise = () => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer();
    return src;
  };

  switch (id) {
    case "kick": {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(150, at);
      osc.frequency.exponentialRampToValueAtTime(48, at + 0.12);
      out.gain.setValueAtTime(gain, at);
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      osc.connect(out);
      osc.start(at);
      osc.stop(at + 0.32);
      break;
    }
    case "snare": {
      const src = noise();
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 1200;
      const body = ctx.createOscillator();
      body.type = "triangle";
      body.frequency.value = 185;
      const bodyGain = ctx.createGain();
      bodyGain.gain.setValueAtTime(gain * 0.5, at);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
      out.gain.setValueAtTime(gain * 0.8, at);
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      src.connect(hp).connect(out);
      body.connect(bodyGain).connect(master());
      src.start(at);
      src.stop(at + 0.2);
      body.start(at);
      body.stop(at + 0.12);
      break;
    }
    case "clap": {
      // Three quick bursts is what makes a clap sound like hands, not noise.
      [0, 0.011, 0.023].forEach((offset, i) => {
        const src = noise();
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 1500;
        bp.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(gain * (i === 2 ? 0.9 : 0.5), at + offset);
        g.gain.exponentialRampToValueAtTime(0.0001, at + offset + (i === 2 ? 0.14 : 0.03));
        src.connect(bp).connect(g).connect(master());
        src.start(at + offset);
        src.stop(at + offset + 0.16);
      });
      return;
    }
    case "hat":
    case "openhat": {
      const long = id === "openhat";
      const src = noise();
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 7500;
      out.gain.setValueAtTime(gain * 0.45, at);
      out.gain.exponentialRampToValueAtTime(0.0001, at + (long ? 0.34 : 0.05));
      src.connect(hp).connect(out);
      src.start(at);
      src.stop(at + (long ? 0.36 : 0.07));
      break;
    }
    case "rim": {
      const osc = ctx.createOscillator();
      osc.type = "square";
      osc.frequency.value = 420;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800;
      out.gain.setValueAtTime(gain * 0.5, at);
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
      osc.connect(bp).connect(out);
      osc.start(at);
      osc.stop(at + 0.06);
      break;
    }
    case "tom": {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, at);
      osc.frequency.exponentialRampToValueAtTime(110, at + 0.18);
      out.gain.setValueAtTime(gain * 0.8, at);
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
      osc.connect(out);
      osc.start(at);
      osc.stop(at + 0.28);
      break;
    }
    case "ride": {
      const src = noise();
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 5200;
      const bell = ctx.createOscillator();
      bell.type = "square";
      bell.frequency.value = 3200;
      const bellGain = ctx.createGain();
      bellGain.gain.setValueAtTime(gain * 0.06, at);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      out.gain.setValueAtTime(gain * 0.22, at);
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      src.connect(hp).connect(out);
      bell.connect(bellGain).connect(master());
      src.start(at);
      src.stop(at + 0.52);
      bell.start(at);
      bell.stop(at + 0.27);
      break;
    }
  }
}

/** Fire one drum immediately, for the pads. */
export function playVoice(id: VoiceId, gain = 0.9) {
  hit(id, audioCtx().currentTime + 0.001, gain);
}

/**
 * Looping sequencer. Steps are scheduled a little ahead of the audio clock so
 * timing doesn't wobble when the browser is busy rendering.
 */
export class DrumMachine {
  private timer: number | null = null;
  private nextStepTime = 0;
  private step = 0;
  private pattern: Pattern = GROOVES[0].pattern;
  private bpm = GROOVES[0].bpm;
  private swing = GROOVES[0].swing;
  private volume = 0.9;
  private onStep: ((step: number) => void) | null = null;

  get playing() {
    return this.timer !== null;
  }

  setPattern(p: Pattern) {
    this.pattern = p;
  }

  setBpm(bpm: number) {
    this.bpm = bpm;
  }

  setSwing(swing: number) {
    this.swing = swing;
  }

  setVolume(v: number) {
    this.volume = v;
  }

  setStepListener(fn: ((step: number) => void) | null) {
    this.onStep = fn;
  }

  start() {
    if (this.timer !== null) return;
    const ctx = audioCtx();
    this.step = 0;
    this.nextStepTime = ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop() {
    if (this.timer === null) return;
    window.clearInterval(this.timer);
    this.timer = null;
    this.onStep?.(-1);
  }

  private schedule() {
    const ctx = audioCtx();
    const stepDur = 60 / this.bpm / 4;
    while (this.nextStepTime < ctx.currentTime + 0.12) {
      const step = this.step;
      const at = this.nextStepTime + (step % 2 === 1 ? stepDur * this.swing : 0);

      for (const v of VOICES) {
        if (this.pattern[v.id][step]) {
          const accent = step % 4 === 0 ? 1 : 0.82;
          hit(v.id, at, this.volume * accent);
        }
      }

      const uiAt = at;
      const delay = Math.max(0, (uiAt - ctx.currentTime) * 1000);
      window.setTimeout(() => this.onStep?.(step), delay);

      this.nextStepTime += stepDur;
      this.step = (step + 1) % STEPS;
    }
  }
}

export const drums = new DrumMachine();

export function clonePattern(p: Pattern): Pattern {
  return VOICES.reduce((acc, v) => {
    acc[v.id] = [...p[v.id]];
    return acc;
  }, {} as Pattern);
}
