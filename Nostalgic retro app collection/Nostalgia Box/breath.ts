import { audio } from "./sound";

export type BreathStatus = "idle" | "asking" | "listening" | "denied" | "unsupported";

export type Breath = {
  stop: () => void;
  /** 0..1 low-frequency energy — a blow reads much higher than speech. */
  level: () => number;
};

export const canListen =
  typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/**
 * Opens the mic and reports breath strength. Must be called from a user
 * gesture; the caller is responsible for calling stop() on unmount.
 */
export async function listenForBreath(): Promise<Breath> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ac = audio();
  const src = ac.createMediaStreamSource(stream);
  const analyser = ac.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.5;
  const lowpass = ac.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 400;
  src.connect(lowpass).connect(analyser);

  const bins = new Uint8Array(analyser.frequencyBinCount);
  const hzPerBin = ac.sampleRate / analyser.fftSize;
  const top = Math.max(1, Math.floor(300 / hzPerBin));

  return {
    level() {
      analyser.getByteFrequencyData(bins);
      let sum = 0;
      for (let i = 1; i <= top; i++) sum += bins[i];
      return Math.min(1, sum / (top * 190));
    },
    stop() {
      try {
        src.disconnect();
        lowpass.disconnect();
      } catch {
        /* already torn down */
      }
      for (const track of stream.getTracks()) track.stop();
    },
  };
}
