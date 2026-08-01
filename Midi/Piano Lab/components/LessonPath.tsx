import { useEffect, useRef, useState } from "react";
import { LESSONS } from "../lessons";

type Props = {
  notes: number[];
  drumsPlaying: boolean;
  onTargets: (pcs: number[]) => void;
};

const STORAGE_KEY = "piano-lab-lessons";

function loadDone(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export default function LessonPath({ notes, drumsPlaying, onTargets }: Props) {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<string[]>(() => loadDone());
  const [seqStep, setSeqStep] = useState(0);
  const [onsets, setOnsets] = useState(0);
  const [riffPcs, setRiffPcs] = useState<number[]>([]);
  const [showHint, setShowHint] = useState(false);
  const prevCount = useRef(0);

  const lesson = LESSONS[index];
  const complete = done.includes(lesson.id);

  useEffect(() => {
    onTargets(lesson.show ?? []);
  }, [lesson, onTargets]);

  useEffect(() => {
    setSeqStep(0);
    setOnsets(0);
    setRiffPcs([]);
    setShowHint(false);
  }, [index]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(done));
    } catch {
      // Storage blocked in private browsing; progress just won't survive a reload.
    }
  }, [done]);

  useEffect(() => {
    const held = new Set(notes.map((n) => n % 12));
    const finish = () => setDone((d) => (d.includes(lesson.id) ? d : [...d, lesson.id]));

    switch (lesson.kind) {
      case "pcs":
        if (lesson.pcs.every((p) => held.has(p))) finish();
        break;
      case "sequence": {
        const target = lesson.sequence[seqStep];
        if (target && target.every((p) => held.has(p))) {
          if (seqStep + 1 >= lesson.sequence.length) finish();
          else setSeqStep(seqStep + 1);
        }
        break;
      }
      case "hands":
        if (notes.some((n) => n < 60) && notes.filter((n) => n >= 60).length >= 2) finish();
        break;
      case "onsets": {
        // Count each fresh chord, not each individual key going down.
        const wasChord = prevCount.current >= 3;
        if (!wasChord && notes.length >= 3) {
          const next = onsets + 1;
          setOnsets(next);
          if (next >= lesson.onsets && drumsPlaying) finish();
        }
        break;
      }
      case "riff": {
        if (notes.some((n) => n < 60)) {
          const high = notes.filter((n) => n >= 60).map((n) => n % 12);
          if (high.length > 0) {
            const merged = Array.from(new Set([...riffPcs, ...high]));
            if (merged.length !== riffPcs.length) setRiffPcs(merged);
            if (merged.length >= 3) finish();
          }
        }
        break;
      }
    }
    prevCount.current = notes.length;
  }, [notes, lesson, seqStep, onsets, riffPcs, drumsPlaying]);

  const progressLabel = () => {
    if (complete) return "Got it";
    switch (lesson.kind) {
      case "sequence":
        return `${seqStep} of ${lesson.sequence.length} done`;
      case "onsets":
        return drumsPlaying
          ? `${Math.min(onsets, lesson.onsets)} of ${lesson.onsets} chords`
          : "start the drums first";
      case "riff":
        return `${Math.min(riffPcs.length, 3)} of 3 notes`;
      default:
        return "listening…";
    }
  };

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#e8442a]">
            Learn the ropes
          </p>
          <h2
            className="mt-1 text-[#f4ece0]"
            style={{ fontFamily: "Fraunces, serif", fontSize: "2rem" }}
          >
            How this instrument actually works
          </h2>
          <p className="mt-2 max-w-2xl font-mono text-[11px] leading-relaxed text-[#9d9084]">
            Eight ideas that add up to a working picture of the keyboard. Each one ticks
            itself off when you play the thing — nothing to click.
          </p>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#6d6259]">
          {done.length} of {LESSONS.length} done
        </p>
      </div>

      <div className="mt-5 flex flex-wrap gap-1.5">
        {LESSONS.map((l, i) => (
          <button
            key={l.id}
            onClick={() => setIndex(i)}
            title={l.title}
            className={`h-7 w-7 rounded-sm font-mono text-[10px] transition-colors ${
              i === index
                ? "bg-[#e8442a] text-[#100d0c]"
                : done.includes(l.id)
                  ? "bg-[#2fbfa2] text-[#0b0908]"
                  : "border border-[#2a2320] text-[#6d6259] hover:border-[#9d9084]"
            }`}
          >
            {done.includes(l.id) && i !== index ? "✓" : i + 1}
          </button>
        ))}
      </div>

      <div
        className={`mt-6 rounded-sm border p-6 transition-colors ${
          complete ? "border-[#2fbfa2] bg-[#141c1a]" : "border-[#2a2320] bg-[#141110]"
        }`}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#6d6259]">
          Step {index + 1}
        </p>
        <h3
          className="mt-2 text-[#f4ece0]"
          style={{ fontFamily: "Fraunces, serif", fontSize: "1.5rem" }}
        >
          {lesson.title}
        </h3>
        <p
          className="mt-3 text-[#e8c9a0]"
          style={{ fontFamily: "Fraunces, serif", fontSize: "1.15rem" }}
        >
          {lesson.big}
        </p>

        <ul className="mt-5 space-y-3">
          {lesson.points.map((p, i) => (
            <li
              key={i}
              className="border-l-2 border-[#2a2320] pl-4 font-mono text-[11px] leading-relaxed text-[#9d9084]"
            >
              {p}
            </li>
          ))}
        </ul>

        <div className="mt-6 rounded-sm border border-[#3a322a] bg-[#0f0c0b] p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#e8442a]">
            Now you try
          </p>
          <p className="mt-2 font-mono text-[12px] leading-relaxed text-[#f4ece0]">
            {lesson.task}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <span
              className={`font-mono text-[10px] uppercase tracking-[0.18em] ${
                complete ? "text-[#2fbfa2]" : "text-[#6d6259]"
              }`}
            >
              {complete ? "✓ " : "○ "}
              {progressLabel()}
            </span>
            <button
              onClick={() => setShowHint((s) => !s)}
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#2fbfa2] underline decoration-dotted underline-offset-2"
            >
              {showHint ? "hide hint" : "stuck?"}
            </button>
          </div>
          {showHint && (
            <p className="mt-3 font-mono text-[11px] leading-relaxed text-[#c9bcae]">
              {lesson.hint}
            </p>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            className="rounded-sm border border-[#4a423b] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#c9bcae] disabled:opacity-30"
          >
            ← Back
          </button>
          {index < LESSONS.length - 1 ? (
            <button
              onClick={() => setIndex((i) => i + 1)}
              className={`rounded-sm px-4 py-2 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors ${
                complete
                  ? "bg-[#2fbfa2] text-[#0b0908]"
                  : "border border-[#4a423b] text-[#c9bcae] hover:border-[#9d9084]"
              }`}
            >
              Next →
            </button>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#6d6259]">
              That's the model — go and jam
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
