// Lazily created on first user gesture to avoid Chrome's autoplay warning
let ctx: AudioContext | null = null;

if (typeof document !== "undefined" && typeof AudioContext !== "undefined") {
  const init = () => {
    if (!ctx) {
      ctx = new AudioContext();
      setTimeout(getReverb, 0);
    }
    document.removeEventListener("pointerdown", init, true);
  };
  document.addEventListener("pointerdown", init, true);
}

function getContext(): AudioContext | null {
  if (typeof AudioContext === "undefined") return null;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function cleanup(...nodes: AudioNode[]): void {
  const last = nodes[nodes.length - 1];
  if (last && "onended" in last) {
    (last as AudioBufferSourceNode | OscillatorNode).onended = () => {
      for (const n of nodes) n.disconnect();
    };
  }
}

// Long diffuse hall — sounds dissolve into it and hang there
let reverbNode: ConvolverNode | null = null;
let reverbGain: GainNode | null = null;

function getReverb(): [ConvolverNode, GainNode] | undefined {
  const c = getContext();
  if (!c) return;
  if (!reverbNode) {
    const length = c.sampleRate * 2.5;
    const impulse = c.createBuffer(2, length, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Slow exponential decay with stereo decorrelation
        data[i] =
          (Math.random() * 2 - 1) *
          Math.exp(-t * 3) *
          0.25 *
          (1 + Math.sin(i * 0.007 * (ch + 1)) * 0.4);
      }
    }
    reverbNode = c.createConvolver();
    reverbNode.buffer = impulse;
    reverbGain = c.createGain();
    reverbGain.gain.value = 0.35;
    reverbNode.connect(reverbGain);
    reverbGain.connect(c.destination);
  }
  return [reverbNode, reverbGain!];
}

export type StepSoundParams = {
  frequency: number;
  detune: number;
  synth: number;
};

const SYNTH_COUNT = 4;

// B – D♯ – F♯ – A♯ – C♯ – E♯ (whole-tone, dreamy) × 4 synth voices
export const stepSoundBank: StepSoundParams[] = Array.from(
  { length: 6 * SYNTH_COUNT },
  (_, i) => {
    const notes = [246.94, 311.13, 369.99, 466.16, 277.18, 349.23];
    return {
      frequency: notes[i % 6]!,
      detune: 0,
      synth: Math.floor(i / 6),
    };
  }
);

// Shared output routing — dry/wet split into reverb
function createOutput(
  c: AudioContext,
  reverb: ConvolverNode,
  dryLevel: number,
  wetLevel: number
): [input: GainNode, cleanup: AudioNode[]] {
  const input = c.createGain();
  input.gain.value = 1;

  const dry = c.createGain();
  dry.gain.value = dryLevel;
  input.connect(dry);
  dry.connect(c.destination);

  const wet = c.createGain();
  wet.gain.value = wetLevel;
  input.connect(wet);
  wet.connect(reverb);

  return [input, [input, dry, wet]];
}

// 0: Drift — detuned sines beating against each other, sub-octave, warm pad
function synthDrift(c: AudioContext, t: number, f: number, out: GainNode) {
  const dur = 1.592;
  const detunes = [-6.8, 0, 6.8];
  const oscs: OscillatorNode[] = [];

  for (const det of detunes) {
    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.value = f;
    osc.detune.value = det + (Math.random() * 4 - 2);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.setTargetAtTime(0.055, t, 0.068);
    gain.gain.setTargetAtTime(0.001, t + 0.3, 0.6);

    osc.connect(gain);
    gain.connect(out);
    oscs.push(osc);
    cleanup(osc, gain);
  }

  // Sub-octave warmth
  const sub = c.createOscillator();
  sub.type = "sine";
  sub.frequency.value = f / 2;
  const subGain = c.createGain();
  subGain.gain.setValueAtTime(0.001, t);
  subGain.gain.setTargetAtTime(0.035, t, 0.1);
  subGain.gain.setTargetAtTime(0.001, t + 0.25, 0.6);
  sub.connect(subGain);
  subGain.connect(out);

  for (const osc of oscs) {
    osc.start(t);
    osc.stop(t + dur);
  }
  sub.start(t);
  sub.stop(t + dur);
  cleanup(sub, subGain);
}

// 1: Glass — bowed harmonics, slow tremolo, bright but filtered
function synthGlass(c: AudioContext, t: number, f: number, out: GainNode) {
  const dur = 1.2;

  // Fundamental + octave — like harmonics on a glass
  const partials = [1, 2];
  const volumes = [0.05, 0.04];

  for (let p = 0; p < partials.length; p++) {
    const osc = c.createOscillator();
    osc.type = "sine";
    osc.frequency.value = f * partials[p]!;
    osc.detune.value = Math.random() * 7 - 3.5;

    // Slow tremolo via LFO — gives it a bowed, living quality
    const lfo = c.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 3 + Math.random() * 2;
    const lfoGain = c.createGain();
    lfoGain.gain.value = volumes[p]! * 0.3;
    lfo.connect(lfoGain);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.setTargetAtTime(volumes[p]!, t, 0.01);
    gain.gain.setTargetAtTime(0.001, t + 0.4, 0.3);
    lfoGain.connect(gain.gain);

    // Highpass to keep only the shimmer
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = f * 0.8;
    hp.Q.value = 0.3;

    osc.connect(hp);
    hp.connect(gain);
    gain.connect(out);

    osc.start(t);
    osc.stop(t + dur);
    lfo.start(t);
    lfo.stop(t + dur);
    cleanup(osc, hp, gain);
    cleanup(lfo, lfoGain);
  }
}

// 2: Breath — mostly filtered noise tuned to the note, ghostly
function synthBreath(c: AudioContext, t: number, f: number, out: GainNode) {
  const dur = 1.283;

  // Pitched noise — narrow bandpass on white noise
  const noise = c.createBufferSource();
  const len = c.sampleRate * dur;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.5;
  }
  noise.buffer = buf;

  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(f * 1.5, t);
  bp.frequency.setTargetAtTime(f * 0.8, t + 0.3, 0.3);
  bp.Q.value = 6;

  const noiseGain = c.createGain();
  noiseGain.gain.setValueAtTime(0.001, t);
  noiseGain.gain.setTargetAtTime(0.04, t, 0.011);
  noiseGain.gain.setTargetAtTime(0.001, t + 0.25, 1);

  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(out);

  // Ghost tone underneath — barely audible sine anchors the pitch
  const ghost = c.createOscillator();
  ghost.type = "sine";
  ghost.frequency.value = f;
  ghost.detune.value = Math.random() * 6 - 3;

  const ghostGain = c.createGain();
  ghostGain.gain.setValueAtTime(0.001, t);
  ghostGain.gain.setTargetAtTime(0.02, t, 0.011);
  ghostGain.gain.setTargetAtTime(0.001, t + 0.2, 1);

  ghost.connect(ghostGain);
  ghostGain.connect(out);

  noise.start(t);
  ghost.start(t);
  ghost.stop(t + dur);
  cleanup(noise, bp, noiseGain);
  cleanup(ghost, ghostGain);
}

// 3: Bell — FM synthesis with harmonic ratio, stays in key
function synthBell(c: AudioContext, t: number, f: number, out: GainNode) {
  const dur = 0.806;

  // FM with 2:1 ratio — sidebands at octaves, always consonant
  const mod = c.createOscillator();
  mod.type = "sine";
  mod.frequency.value = f * 2;

  // Modulation depth decays — complex attack settles to pure tone
  const modGain = c.createGain();
  modGain.gain.setValueAtTime(f * 0.6, t);
  modGain.gain.setTargetAtTime(f * 0.05, t, 0.25);

  const carrier = c.createOscillator();
  carrier.type = "sine";
  carrier.frequency.value = f;

  mod.connect(modGain);
  modGain.connect(carrier.frequency);

  const env = c.createGain();
  env.gain.setValueAtTime(0.001, t);
  env.gain.setTargetAtTime(0.06, t, 0.001);
  env.gain.setTargetAtTime(0.001, t + 0.3, 1.5);

  // Lowpass to soften the FM overtones
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(f * 4, t);
  lp.frequency.setTargetAtTime(f * 1.2, t + 0.2, 0.4);
  lp.Q.value = 0.5;

  carrier.connect(lp);
  lp.connect(env);
  env.connect(out);

  mod.start(t);
  carrier.start(t);
  mod.stop(t + dur);
  carrier.stop(t + dur);
  cleanup(mod, modGain);
  cleanup(carrier, lp, env);
}

const synthEngines = [synthDrift, synthGlass, synthBreath, synthBell];

const synthConfigs = [
  {
    dry: 0.4,
    wet: 0.7,
    brightness: 3,
    resonance: 0.5,
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
  },
  {
    dry: 0.4,
    wet: 0.8,
    brightness: 2,
    resonance: 0.5,
    eqLow: 3,
    eqMid: 0,
    eqHigh: 0,
  },
  {
    dry: 0.4,
    wet: 0.9,
    brightness: 3,
    resonance: 0.1,
    eqLow: 2.45,
    eqMid: 0,
    eqHigh: -12,
  },
  {
    dry: 0.4,
    wet: 0.8,
    brightness: 4.5,
    resonance: 0.5,
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
  },
];

export function playStepSound({ frequency, synth }: StepSoundParams): void {
  const c = getContext();
  if (!c) return;
  const t = c.currentTime;
  const [reverb] = getReverb()!;

  const config = synthConfigs[synth % SYNTH_COUNT]!;

  // Lowpass filter — brightness controls how open it is
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(frequency * config.brightness, t);
  filter.frequency.setTargetAtTime(frequency * 0.8, t + 0.2, 0.3);
  filter.Q.value = config.resonance;

  // EQ chain — only create bands with non-zero gain
  let lastNode: AudioNode = filter;
  const eqNodes: AudioNode[] = [];

  if (config.eqLow !== 0) {
    const low = c.createBiquadFilter();
    low.type = "lowshelf";
    low.frequency.value = 300;
    low.gain.value = config.eqLow;
    lastNode.connect(low);
    lastNode = low;
    eqNodes.push(low);
  }

  if (config.eqMid !== 0) {
    const mid = c.createBiquadFilter();
    mid.type = "peaking";
    mid.frequency.value = 1000;
    mid.Q.value = 1;
    mid.gain.value = config.eqMid;
    lastNode.connect(mid);
    lastNode = mid;
    eqNodes.push(mid);
  }

  if (config.eqHigh !== 0) {
    const high = c.createBiquadFilter();
    high.type = "highshelf";
    high.frequency.value = 3000;
    high.gain.value = config.eqHigh;
    lastNode.connect(high);
    lastNode = high;
    eqNodes.push(high);
  }

  const [output, outputNodes] = createOutput(c, reverb, config.dry, config.wet);
  lastNode.connect(output);

  synthEngines[synth % SYNTH_COUNT]!(c, t, frequency, filter);

  // Cleanup the shared output chain via a silent oscillator that ends last
  const sentinel = c.createOscillator();
  sentinel.frequency.value = 0;
  const silentGain = c.createGain();
  silentGain.gain.value = 0;
  sentinel.connect(silentGain);
  silentGain.connect(c.destination);
  sentinel.start(t);
  sentinel.stop(t + 2);
  cleanup(sentinel, silentGain, filter, ...eqNodes, ...outputNodes);
}

// Granular scatter — filtered noise grains tumbling downward
export function playShuffle(): void {
  const c = getContext();
  if (!c) return;
  const t = c.currentTime;

  const grainCount = 6;
  for (let g = 0; g < grainCount; g++) {
    const offset = g * 0.032 + Math.random() * 0.008;
    const noise = c.createBufferSource();
    const len = c.sampleRate * (0.01 + Math.random() * 0.008);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / 40);
    }
    noise.buffer = buf;

    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    // Pitch descends across the grain scatter
    filter.frequency.value =
      2800 - (g / (grainCount - 1)) * 589 + Math.random() * 200;
    filter.Q.value = 5.75;

    const gain = c.createGain();
    const vol = 0.1 * (1 - (g / grainCount) * 0.6);
    gain.gain.setValueAtTime(vol, t + offset);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    noise.start(t + offset);
    cleanup(noise, filter, gain);
  }
}
