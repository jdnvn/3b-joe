let ctx: AudioContext | null = null;

export function audio(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function blip(freq: number, duration = 0.12, type: OscillatorType = "square", gain = 0.14) {
  const ac = audio();
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
  osc.connect(g).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + duration);
}

export function sweep(from: number, to: number, duration = 0.3, type: OscillatorType = "sawtooth", gain = 0.1) {
  const ac = audio();
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), ac.currentTime + duration);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
  osc.connect(g).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + duration);
}

function noiseBuffer(ac: AudioContext, seconds: number) {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** Short filtered noise burst — pops, splashes, crumples. */
export function noise(duration = 0.2, freq = 900, q = 1, gain = 0.25) {
  const ac = audio();
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, duration);
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
}

/** Looping tone with a live gain/pitch handle — lighter hiss, saber hum. */
export function drone(freq: number, type: OscillatorType = "sawtooth") {
  const ac = audio();
  const osc = ac.createOscillator();
  const osc2 = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc2.type = type;
  osc.frequency.value = freq;
  osc2.frequency.value = freq * 1.5;
  g.gain.value = 0;
  osc.connect(g);
  osc2.connect(g);
  g.connect(ac.destination);
  osc.start();
  osc2.start();
  return {
    set volume(v: number) {
      g.gain.setTargetAtTime(v, ac.currentTime, 0.05);
    },
    set pitch(v: number) {
      osc.frequency.setTargetAtTime(v, ac.currentTime, 0.05);
      osc2.frequency.setTargetAtTime(v * 1.5, ac.currentTime, 0.05);
    },
    stop() {
      g.gain.setTargetAtTime(0, ac.currentTime, 0.05);
      osc.stop(ac.currentTime + 0.4);
      osc2.stop(ac.currentTime + 0.4);
    },
  };
}
