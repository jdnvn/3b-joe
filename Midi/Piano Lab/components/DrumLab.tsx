import { useEffect, useState } from "react";
import {
  clonePattern,
  drums,
  GROOVE_FOR_VIBE,
  GROOVES,
  playVoice,
  STEPS,
  VOICES,
  type Pattern,
  type VoiceId,
} from "../drums";
import { noteForVoice, type PadMap } from "../pads";

type Props = {
  vibeId: string;
  vibeName: string;
  padMap: PadMap;
  learning: VoiceId | null;
  setLearning: (v: VoiceId | null) => void;
  midiFlash: VoiceId | null;
  midiReady: boolean;
  onPlayingChange: (playing: boolean) => void;
};

export default function DrumLab({
  vibeId,
  vibeName,
  padMap,
  learning,
  setLearning,
  midiFlash,
  midiReady,
  onPlayingChange,
}: Props) {
  const [grooveId, setGrooveId] = useState(GROOVES[0].id);
  const [pattern, setPattern] = useState<Pattern>(() => clonePattern(GROOVES[0].pattern));
  const [bpm, setBpm] = useState(GROOVES[0].bpm);
  const [swing, setSwing] = useState(GROOVES[0].swing);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const [flash, setFlash] = useState<string | null>(null);

  const suggestedId = GROOVE_FOR_VIBE[vibeId];
  const suggested = GROOVES.find((g) => g.id === suggestedId);

  useEffect(() => {
    drums.setStepListener(setStep);
    return () => drums.setStepListener(null);
  }, []);

  useEffect(() => {
    drums.setPattern(pattern);
  }, [pattern]);

  useEffect(() => {
    drums.setBpm(bpm);
  }, [bpm]);

  useEffect(() => {
    drums.setSwing(swing);
  }, [swing]);

  useEffect(() => () => drums.stop(), []);

  const loadGroove = (id: string) => {
    const g = GROOVES.find((x) => x.id === id);
    if (!g) return;
    setGrooveId(id);
    setPattern(clonePattern(g.pattern));
    setBpm(g.bpm);
    setSwing(g.swing);
  };

  const toggle = (voice: string, i: number) => {
    setPattern((prev) => {
      const next = clonePattern(prev);
      next[voice as keyof Pattern][i] = !next[voice as keyof Pattern][i];
      return next;
    });
  };

  const togglePlay = () => {
    if (drums.playing) {
      drums.stop();
      setPlaying(false);
      onPlayingChange(false);
    } else {
      drums.start();
      setPlaying(true);
      onPlayingChange(true);
    }
  };

  // Letter keys under your left hand fire the pads, so you can play along.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      const voice = VOICES.find((v) => v.key === e.key.toLowerCase());
      if (!voice) return;
      playVoice(voice.id);
      setFlash(voice.id);
      window.setTimeout(() => setFlash((f) => (f === voice.id ? null : f)), 120);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#e8442a]">
            Something to play along to
          </p>
          <h2
            className="mt-1 text-[#f4ece0]"
            style={{ fontFamily: "Fraunces, serif", fontSize: "2rem" }}
          >
            Drum kit
          </h2>
          <p className="mt-2 max-w-2xl font-mono text-[11px] leading-relaxed text-[#9d9084]">
            Hit play, then hold chords over the top. Tap the pads to play drums by hand, or
            click the grid to build your own beat.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={togglePlay}
            className={`rounded-sm px-5 py-2 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors ${
              playing
                ? "bg-[#e8442a] text-[#100d0c]"
                : "bg-[#f4ece0] text-[#100d0c] hover:bg-[#e8442a]"
            }`}
          >
            {playing ? "■ Stop" : "▶ Play"}
          </button>
          <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#6d6259]">
            Speed
            <input
              type="range"
              min={54}
              max={168}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="w-28 accent-[#e8442a]"
            />
            <span className="w-14 tracking-normal text-[#c9bcae]">{bpm} bpm</span>
          </label>
          <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#6d6259]">
            Swing
            <input
              type="range"
              min={0}
              max={45}
              value={Math.round(swing * 100)}
              onChange={(e) => setSwing(Number(e.target.value) / 100)}
              className="w-20 accent-[#e8442a]"
            />
          </label>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {GROOVES.map((g) => {
          const on = g.id === grooveId;
          return (
            <button
              key={g.id}
              onClick={() => loadGroove(g.id)}
              className={`rounded-sm px-3 py-2 font-mono text-[11px] tracking-[0.06em] transition-colors ${
                on
                  ? "bg-[#e8442a] text-[#100d0c]"
                  : "border border-[#2a2320] text-[#c9bcae] hover:border-[#9d9084]"
              }`}
            >
              {g.name}
            </button>
          );
        })}
      </div>

      <p className="mt-3 font-mono text-[11px] leading-relaxed text-[#9d9084]">
        {GROOVES.find((g) => g.id === grooveId)?.blurb}
        {suggested && suggested.id !== grooveId && (
          <>
            {" "}
            <button
              onClick={() => loadGroove(suggested.id)}
              className="text-[#2fbfa2] underline decoration-dotted underline-offset-2"
            >
              Try {suggested.name} with {vibeName}
            </button>
          </>
        )}
      </p>

      <div className="mt-6 overflow-x-auto rounded-sm border border-[#2a2320] bg-[#0f0c0b] p-4">
        <div className="min-w-[640px]">
          <div className="flex gap-1 pl-28">
            {Array.from({ length: STEPS }, (_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 rounded-sm ${
                  step === i ? "bg-[#e8442a]" : i % 4 === 0 ? "bg-[#4a423b]" : "bg-[#241f1c]"
                }`}
              />
            ))}
          </div>

          {VOICES.map((v) => (
            <div key={v.id} className="mt-1.5 flex items-center gap-1">
              <button
                onClick={() => {
                  playVoice(v.id);
                  setFlash(v.id);
                  window.setTimeout(() => setFlash((f) => (f === v.id ? null : f)), 120);
                }}
                title={v.hint}
                className={`w-28 shrink-0 rounded-sm border px-2 py-1.5 text-left font-mono text-[10px] transition-colors ${
                  flash === v.id
                    ? "border-[#e8442a] bg-[#e8442a] text-[#100d0c]"
                    : "border-[#2a2320] text-[#c9bcae] hover:border-[#9d9084]"
                }`}
              >
                {v.name}
                <span className="ml-1 text-[#6d6259]">{v.key.toUpperCase()}</span>
              </button>
              {pattern[v.id].map((on, i) => (
                <button
                  key={i}
                  onClick={() => toggle(v.id, i)}
                  className={`h-7 flex-1 rounded-sm border transition-colors ${
                    on
                      ? "border-[#2fbfa2] bg-[#2fbfa2]"
                      : i % 4 === 0
                        ? "border-[#3a322a] bg-[#1a1614] hover:bg-[#241f1c]"
                        : "border-[#241f1c] bg-[#141110] hover:bg-[#1f1a17]"
                  } ${step === i ? "ring-1 ring-[#e8442a]" : ""}`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 rounded-sm border border-[#2a2320] bg-[#141110] p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#e8442a]">
              Your MPK pads
            </p>
            <p className="mt-2 max-w-xl font-mono text-[11px] leading-relaxed text-[#9d9084]">
              {midiReady
                ? "Hit a pad on the controller — it should light up here. If the wrong drum fires, click Reassign and hit the pad you want it on."
                : "Connect your controller at the top of the page, then hit a pad. Harder hits play louder."}
            </p>
          </div>
          {learning && (
            <button
              onClick={() => setLearning(null)}
              className="rounded-sm border border-[#e8442a] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#e8442a]"
            >
              Cancel
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {VOICES.map((v) => {
            const note = noteForVoice(padMap, v.id);
            const lit = flash === v.id || midiFlash === v.id;
            const waiting = learning === v.id;
            return (
              <div
                key={v.id}
                className={`rounded-sm border p-3 transition-colors ${
                  waiting
                    ? "border-[#e8442a] bg-[#231512]"
                    : lit
                      ? "border-[#2fbfa2] bg-[#16211e]"
                      : "border-[#2a2320] bg-[#0f0c0b]"
                }`}
              >
                <button
                  onClick={() => {
                    playVoice(v.id);
                    setFlash(v.id);
                    window.setTimeout(() => setFlash((f) => (f === v.id ? null : f)), 120);
                  }}
                  className="block w-full text-left"
                >
                  <span className="block font-mono text-[12px] text-[#f4ece0]">{v.name}</span>
                  <span className="mt-0.5 block font-mono text-[10px] text-[#6d6259]">
                    {v.hint}
                  </span>
                </button>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[#6d6259]">
                    {waiting
                      ? "hit a pad…"
                      : note === null
                        ? "not assigned"
                        : `pad note ${note}`}
                  </span>
                  <button
                    onClick={() => setLearning(waiting ? null : v.id)}
                    className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#2fbfa2] underline decoration-dotted underline-offset-2"
                  >
                    {waiting ? "waiting" : "reassign"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-3 font-mono text-[10px] leading-relaxed text-[#6d6259]">
        Each row is one drum, each column is one tick. The four wider gaps are the four
        beats of the bar. Click a drum's name to hear it, or use the letter keys Z X C V B N
        M , with your left hand.
      </p>
    </section>
  );
}
