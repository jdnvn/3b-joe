/** One AudioContext shared by the keys and the drums, so they stay in sync. */
let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let noise: AudioBuffer | null = null;

export function audioCtx(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    const g = ctx.createGain();
    g.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    g.connect(comp).connect(ctx.destination);
    bus = g;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function master(): GainNode {
  audioCtx();
  return bus!;
}

/** A second of white noise, reused by every drum voice. */
export function noiseBuffer(): AudioBuffer {
  const c = audioCtx();
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}
