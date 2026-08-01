import { useCallback, useEffect, useMemo, useState } from "react";
import GuitarChords from "./components/GuitarChords";
import DrumLab from "./components/DrumLab";
import LessonPath from "./components/LessonPath";
import Keyboard from "./components/Keyboard";
import ProgressionLab from "./components/ProgressionLab";
import Readout from "./components/Readout";
import VibeLab from "./components/VibeLab";
import VoicingLab from "./components/VoicingLab";
import { PRESETS, synth } from "./synth";
import { playVoice, type VoiceId } from "./drums";
import { assignPad, loadPadMap, savePadMap, type PadMap } from "./pads";
import { detectChord, pcOf, QUALITY_INTS, type ChordSpec } from "./theory";
import { useMidi } from "./useMidi";
import { buildChord, GUITAR_CHORDS, scalePcs, shapeToKeys, VIBES, type BuiltChord } from "./vibes";

const KEY_TO_OFFSET: Record<string, number> = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11,
  k: 12, o: 13, l: 14, p: 15, ";": 16, "'": 17,
};

type Pick =
  | { kind: "vibe"; index: number }
  | { kind: "guitar"; index: number };

export default function App() {
  const [flats, setFlats] = useState(false);
  const [keyName, setKeyName] = useState("C");
  const [progIndex, setProgIndex] = useState(0);
  const [focus, setFocus] = useState<ChordSpec | null>(null);
  const [hover, setHover] = useState<number[] | null>(null);
  const [vibeId, setVibeId] = useState(VIBES[0].id);
  const [pick, setPick] = useState<Pick>({ kind: "vibe", index: 0 });
  const [riff, setRiff] = useState(false);
  const [sound, setSound] = useState(PRESETS[0].id);
  const [showTheory, setShowTheory] = useState(false);
  const [padMap, setPadMap] = useState<PadMap>(() => loadPadMap());
  const [learning, setLearning] = useState<VoiceId | null>(null);
  const [padFlash, setPadFlash] = useState<VoiceId | null>(null);
  const [drumsPlaying, setDrumsPlaying] = useState(false);
  const [lessonGhost, setLessonGhost] = useState<number[]>([]);
  const handleLessonTargets = useCallback((pcs: number[]) => setLessonGhost(pcs), []);

  const midi = useMidi(
    (note, vel) => synth.noteOn(note, vel),
    (note) => synth.noteOff(note),
    {
      isPad: (note) => padMap[note] !== undefined,
      onPad: (note, vel) => {
        const voice = padMap[note];
        if (!voice) return;
        playVoice(voice, Math.min(1, vel / 110));
        setPadFlash(voice);
        window.setTimeout(() => setPadFlash((f) => (f === voice ? null : f)), 130);
      },
      onAnyNote: (note) => {
        if (!learning) return;
        setPadMap((prev) => {
          const next = assignPad(prev, note, learning);
          savePadMap(next);
          return next;
        });
        setLearning(null);
      },
    },
  );

  useEffect(() => {
    synth.setPreset(sound);
  }, [sound]);

  // Computer keyboard fallback, so the lab works before the controller is plugged in.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      const off = KEY_TO_OFFSET[e.key.toLowerCase()];
      if (off === undefined) return;
      synth.unlock();
      midi.press(60 + off, 90);
    };
    const up = (e: KeyboardEvent) => {
      const off = KEY_TO_OFFSET[e.key.toLowerCase()];
      if (off !== undefined) midi.release(60 + off);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [midi.press, midi.release]);

  const notes = useMemo(() => [...midi.active.keys()], [midi.active]);
  const activePcs = useMemo(() => new Set(notes.map((n) => n % 12)), [notes]);
  const detected = useMemo(() => detectChord(notes, flats), [notes, flats]);

  const focusChord: ChordSpec | null =
    focus ??
    (detected
      ? {
          degree: "played",
          rootPc: detected.rootPc,
          quality: /m7/.test(detected.symbol)
            ? "m7"
            : /maj7/.test(detected.symbol)
              ? "maj7"
              : /7/.test(detected.symbol)
                ? "dom7"
                : /dim/.test(detected.symbol)
                  ? "dim"
                  : /m/.test(detected.symbol.slice(1))
                    ? "min"
                    : "maj",
          label: detected.symbol,
        }
      : null);

  const ghost =
    lessonGhost.length > 0
      ? lessonGhost
      : (hover ?? (focus ? QUALITY_INTS[focus.quality].map((i) => focus.rootPc + i) : []));

  const audition = (notesToPlay: number[]) => {
    synth.unlock();
    synth.strike(notesToPlay);
  };

  const vibe = VIBES.find((v) => v.id === vibeId) ?? VIBES[0];
  const keyPc = pcOf(keyName);

  const shown: BuiltChord =
    pick.kind === "vibe"
      ? buildChord(keyPc, vibe.chords[Math.min(pick.index, vibe.chords.length - 1)], flats)
      : (() => {
          const g = GUITAR_CHORDS[pick.index];
          return shapeToKeys(g.rootPc, g.ints, g.suffix, g.feel, flats);
        })();

  const exact = [shown.bass, ...shown.right];
  const marks: Record<number, string> = { [shown.bass]: "L5" };
  shown.right.forEach((n, i) => {
    marks[n] = `R${shown.fingers[i]}`;
  });
  const hint = riff && pick.kind === "vibe" ? scalePcs(keyPc, vibe.scale.ints) : [];

  const playLoop = () => {
    synth.unlock();
    vibe.chords.forEach((c, i) => {
      const built = buildChord(keyPc, c, flats);
      setTimeout(() => {
        setPick({ kind: "vibe", index: i });
        synth.strike([built.bass, ...built.right], 1000);
      }, i * 1150);
    });
  };

  return (
    <div className="min-h-screen bg-[#100d0c] text-[#f4ece0]">
      <title>Piano Lab — find chords by vibe</title>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=IBM+Plex+Mono:wght@400;500&display=swap');
        body { font-family: 'IBM Plex Mono', ui-monospace, monospace; }
        .grain:before {
          content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 50; opacity: .22;
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)' opacity='.5'/%3E%3C/svg%3E");
        }
      `}</style>
      <div className="grain" />

      <header className="border-b border-[#2a2320]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-6 px-6 py-8">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-[#e8442a]">
              Six strings → eighty-eight keys
            </p>
            <h1
              className="mt-2 leading-[0.9] text-[#f4ece0]"
              style={{ fontFamily: "Fraunces, serif", fontSize: "clamp(2.4rem,5vw,3.6rem)" }}
            >
              Piano Lab
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#6d6259]">
              Sound
              <select
                value={sound}
                onChange={(e) => {
                  synth.unlock();
                  setSound(e.target.value);
                }}
                className="rounded-sm border border-[#4a423b] bg-[#141110] px-2 py-1.5 font-mono text-[11px] tracking-normal text-[#f4ece0]"
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => {
                synth.unlock();
                midi.connect();
              }}
              className="rounded-sm bg-[#f4ece0] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#100d0c] transition-colors hover:bg-[#e8442a]"
            >
              {midi.status === "ready" ? "Rescan MIDI" : "Connect MIDI"}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6">
        <p className="py-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[#6d6259]">
          {midi.status === "ready" && midi.devices.length > 0
            ? `● ${midi.devices.join(" · ")}`
            : midi.status === "ready"
              ? "○ MIDI on, no inputs found — check the cable"
              : midi.status === "unsupported"
                ? "○ this browser has no Web MIDI — use Chrome, or play with your computer keys (A–;)"
                : midi.status === "denied"
                  ? "○ MIDI permission denied — reload and allow"
                  : "○ not connected — hit Connect MIDI, or play with your computer keys (A–;)"}
        </p>
        <p className="py-3 font-mono text-[10px] text-[#6d6259]">
          {PRESETS.find((p) => p.id === sound)?.blurb}
        </p>
      </div>

      <main className="mx-auto max-w-6xl space-y-14 px-6 pb-24">
        <div>
          <div className="rounded-sm border border-[#2a2320] bg-[#0b0908] p-3 pb-8 shadow-[0_20px_60px_rgba(0,0,0,.6)]">
            <Keyboard
              active={midi.active}
              ghost={ghost}
              exact={exact}
              hint={hint}
              marks={marks}
              flats={flats}
              onPress={(n) => {
                synth.unlock();
                midi.press(n);
              }}
              onRelease={(n) => midi.release(n)}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[10px] text-[#6d6259]">
            <span
              className="text-[#f4ece0]"
              style={{ fontFamily: "Fraunces, serif", fontSize: "1.1rem" }}
            >
              {shown.label}
            </span>
            <span>
              <span className="inline-block h-2 w-3 translate-y-px rounded-sm bg-[#7fd4bf]" /> keys
              to hold
            </span>
            <span>
              <span className="inline-block h-2 w-3 translate-y-px rounded-sm bg-[#f6ecd0]" /> safe
              to riff on
            </span>
            <span>
              <span className="inline-block h-2 w-3 translate-y-px rounded-sm bg-[#e8442a]" /> what
              you're playing
            </span>
            <span>
              <span className="text-[#c9bcae]">L</span> = left hand,{" "}
              <span className="text-[#c9bcae]">R</span> = right hand.{" "}
              <span className="text-[#c9bcae]">1</span> is your thumb,{" "}
              <span className="text-[#c9bcae]">5</span> your little finger.
            </span>
          </div>
        </div>

        <LessonPath
          notes={notes}
          drumsPlaying={drumsPlaying}
          onTargets={handleLessonTargets}
        />

        <GuitarChords
          selected={pick.kind === "guitar" ? pick.index : null}
          setSelected={(index) => setPick({ kind: "guitar", index })}
          flats={flats}
          onAudition={audition}
        />

        <VibeLab
          vibe={vibe}
          setVibeId={setVibeId}
          keyName={keyName}
          keyPc={keyPc}
          setKeyName={setKeyName}
          chordIndex={pick.kind === "vibe" ? pick.index : null}
          setChordIndex={(index) => setPick({ kind: "vibe", index })}
          riff={riff}
          setRiff={setRiff}
          flats={flats}
          onAudition={audition}
          onPlayLoop={playLoop}
        />

        <DrumLab
          vibeId={vibe.id}
          vibeName={vibe.name}
          padMap={padMap}
          learning={learning}
          setLearning={setLearning}
          midiFlash={padFlash}
          midiReady={midi.status === "ready" && midi.devices.length > 0}
          onPlayingChange={setDrumsPlaying}
        />

        <section className="border-t border-[#2a2320] pt-8">
          <h2
            className="text-[#f4ece0]"
            style={{ fontFamily: "Fraunces, serif", fontSize: "1.5rem" }}
          >
            Three things to try today
          </h2>
          <ol className="mt-4 grid gap-4 font-mono text-[11px] leading-relaxed text-[#9d9084] md:grid-cols-3">
            {[
              "Pick a guitar chord you know above and find it on the keys without looking at the screen. Do that for four chords.",
              "Start a beat, then hold one chord and change it only when the loop comes back around. Playing in time beats playing lots of notes.",
              "Same beat, turn on the safe keys, and let your right hand wander over them while your left hand holds the chord. That's you improvising.",
            ].map((t, i) => (
              <li key={i} className="border-l-2 border-[#e8442a] pl-4">
                <span className="block text-[#e8442a]">0{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-[#2a2320] pt-8">
          <button
            onClick={() => setShowTheory((s) => !s)}
            className="rounded-sm border border-[#4a423b] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9bcae] hover:border-[#9d9084]"
          >
            {showTheory ? "Hide the theory tools" : "Show the theory tools"}
          </button>
          <p className="mt-3 font-mono text-[10px] leading-relaxed text-[#6d6259]">
            Note names, chord spelling and voicings. Ignore all of this until you want it.
          </p>

          {showTheory && (
            <div className="mt-8 space-y-14">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => setFlats((f) => !f)}
                  className="rounded-sm border border-[#4a423b] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#c9bcae] hover:border-[#9d9084]"
                >
                  {flats ? "♭ flats" : "♯ sharps"}
                </button>
              </div>

              <div className="rounded-sm border border-[#2a2320] bg-[#141110] p-6">
                <Readout notes={notes} flats={flats} detected={detected} />
              </div>

              <ProgressionLab
                keyName={keyName}
                setKeyName={setKeyName}
                progIndex={progIndex}
                setProgIndex={setProgIndex}
                focus={focus}
                setFocus={setFocus}
                activePcs={activePcs}
                flats={flats}
                onAudition={(c) =>
                  audition(QUALITY_INTS[c.quality].map((i) => 60 + c.rootPc + i))
                }
              />

              <VoicingLab chord={focusChord} flats={flats} onAudition={audition} onHover={setHover} />
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
