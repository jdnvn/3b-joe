import { noteName } from "../theory";

const WHITE = [0, 2, 4, 5, 7, 9, 11];

type Props = {
  low?: number;
  high?: number;
  active: Map<number, number>;
  /** Pitch classes ghosted as a target, in every octave. */
  ghost?: number[];
  /** Specific MIDI notes to hold down — highlighted stronger than `ghost`. */
  exact?: number[];
  /** Pitch classes that are merely safe to play over — a faint wash. */
  hint?: number[];
  /** Short label drawn on a specific MIDI key, e.g. a finger number. */
  marks?: Record<number, string>;
  flats?: boolean;
  onPress?: (n: number) => void;
  onRelease?: (n: number) => void;
  labels?: boolean;
};

export default function Keyboard({
  low = 36,
  high = 84,
  active,
  ghost = [],
  exact = [],
  hint = [],
  marks = {},
  flats = false,
  onPress,
  onRelease,
  labels = true,
}: Props) {
  const whites: number[] = [];
  for (let n = low; n <= high; n++) if (WHITE.includes(n % 12)) whites.push(n);
  const w = 100 / whites.length;
  const ghostPcs = new Set(ghost.map((g) => g % 12));
  const hintPcs = new Set(hint.map((g) => g % 12));
  const exactNotes = new Set(exact);

  const handlers = (n: number) =>
    onPress
      ? {
          onPointerDown: (e: React.PointerEvent) => {
            e.preventDefault();
            onPress(n);
          },
          onPointerUp: () => onRelease?.(n),
          onPointerLeave: () => onRelease?.(n),
        }
      : {};

  return (
    <div className="relative w-full select-none" style={{ height: 168 }}>
      <div className="absolute inset-0 flex">
        {whites.map((n) => {
          const on = active.has(n);
          const hold = exactNotes.has(n);
          const target = ghostPcs.has(n % 12);
          const safe = hintPcs.has(n % 12);
          return (
            <div
              key={n}
              {...handlers(n)}
              className={`relative flex-1 rounded-b-[3px] border-r border-black/30 transition-colors duration-75 ${
                on
                  ? "bg-[#e8442a]"
                  : hold
                    ? "bg-[#7fd4bf]"
                    : target
                      ? "bg-[#cfe8df]"
                      : safe
                        ? "bg-[#f6ecd0]"
                        : "bg-[#efe6d7] hover:bg-[#e5dac7]"
              }`}
              style={{ boxShadow: on ? "inset 0 -14px 22px rgba(0,0,0,.25)" : "inset 0 -10px 18px rgba(0,0,0,.10)" }}
            >
              {marks[n] && (
                <span className="absolute bottom-7 left-1/2 -translate-x-1/2 rounded-full bg-[#100d0c] px-1.5 py-0.5 font-mono text-[9px] font-medium text-[#f4ece0]">
                  {marks[n]}
                </span>
              )}
              {labels && n % 12 === 0 && (
                <span className="absolute bottom-1.5 left-0 right-0 text-center font-mono text-[9px] tracking-widest text-black/45">
                  {noteName(n, flats)}
                  {Math.floor(n / 12) - 1}
                </span>
              )}
              {target && !on && !hold && (
                <span className="absolute bottom-6 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#1c8f7c]" />
              )}
            </div>
          );
        })}
      </div>
      <div className="pointer-events-none absolute inset-0">
        {whites.map((n, i) => {
          const black = n + 1;
          if (WHITE.includes(black % 12) || black > high) return null;
          const on = active.has(black);
          const hold = exactNotes.has(black);
          const target = ghostPcs.has(black % 12);
          const safe = hintPcs.has(black % 12);
          return (
            <div
              key={black}
              {...handlers(black)}
              className={`pointer-events-auto absolute top-0 rounded-b-[3px] transition-colors duration-75 ${
                on
                  ? "bg-[#e8442a]"
                  : hold
                    ? "bg-[#2fbfa2]"
                    : target
                      ? "bg-[#1c8f7c]"
                      : safe
                        ? "bg-[#3a322a]"
                        : "bg-[#171310] hover:bg-[#2a2320]"
              }`}
              style={{
                left: `calc(${(i + 1) * w}% - ${w * 0.3}%)`,
                width: `${w * 0.6}%`,
                height: "62%",
                boxShadow: "0 6px 10px rgba(0,0,0,.45)",
              }}
            >
              {marks[black] && (
                <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-[#100d0c] px-1.5 py-0.5 font-mono text-[9px] font-medium text-[#f4ece0]">
                  {marks[black]}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
