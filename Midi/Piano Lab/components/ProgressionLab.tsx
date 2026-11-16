import { chordInKey, KEYS, pcOf, PROGRESSIONS, QUALITY_INTS, type ChordSpec } from "../theory";

export default function ProgressionLab({
  keyName,
  setKeyName,
  progIndex,
  setProgIndex,
  focus,
  setFocus,
  activePcs,
  flats,
  onAudition,
}: {
  keyName: string;
  setKeyName: (k: string) => void;
  progIndex: number;
  setProgIndex: (i: number) => void;
  focus: ChordSpec | null;
  setFocus: (c: ChordSpec | null) => void;
  activePcs: Set<number>;
  flats: boolean;
  onAudition: (c: ChordSpec) => void;
}) {
  const keyPc = pcOf(keyName);
  const prog = PROGRESSIONS[progIndex];
  const chords = prog.degrees.map((d) => chordInKey(keyPc, d, flats));

  const isMatched = (c: ChordSpec) =>
    QUALITY_INTS[c.quality].every((i) => activePcs.has((c.rootPc + i) % 12));

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            className="text-[#f4ece0]"
            style={{ fontFamily: "Fraunces, serif", fontSize: "1.9rem", lineHeight: 1 }}
          >
            Progressions
          </h2>
          <p className="mt-2 max-w-md font-mono text-[11px] leading-relaxed text-[#9d9084]">
            Pick one. The target notes ghost onto the keyboard in teal; play them and they turn red.
            Loop it four times before you move on.
          </p>
        </div>
        <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#9d9084]">
          Key
          <select
            value={keyName}
            onChange={(e) => {
              setKeyName(e.target.value);
              setFocus(null);
            }}
            className="rounded-sm border border-[#4a423b] bg-[#171310] px-2 py-1 font-mono text-xs tracking-normal text-[#f4ece0] outline-none focus:border-[#e8442a]"
          >
            {KEYS.map((k) => (
              <option key={k} value={k}>
                {k} major
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 flex flex-wrap gap-1.5">
        {PROGRESSIONS.map((p, i) => (
          <button
            key={p.name}
            onClick={() => {
              setProgIndex(i);
              setFocus(null);
            }}
            className={`rounded-sm px-3 py-1.5 font-mono text-[11px] transition-colors ${
              i === progIndex
                ? "bg-[#e8442a] text-[#171310]"
                : "border border-[#4a423b] text-[#c9bcae] hover:border-[#9d9084]"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>

      <p className="mt-5 border-l-2 border-[#3ad0c0] pl-4 font-mono text-[11px] italic leading-relaxed text-[#c9bcae]">
        {prog.note}
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {chords.map((c, i) => {
          const selected = focus?.label === c.label && focus?.degree === c.degree;
          const matched = isMatched(c);
          return (
            <button
              key={i}
              onClick={() => {
                setFocus(c);
                onAudition(c);
              }}
              className={`group relative overflow-hidden rounded-sm border p-4 text-left transition-all ${
                matched
                  ? "border-[#3ad0c0] bg-[#3ad0c0]/10"
                  : selected
                    ? "border-[#e8442a] bg-[#e8442a]/10"
                    : "border-[#332c27] bg-[#141110] hover:border-[#6d6259]"
              }`}
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#9d9084]">
                {c.degree}
              </span>
              <span
                className="mt-1 block text-[#f4ece0]"
                style={{ fontFamily: "Fraunces, serif", fontSize: "1.7rem", lineHeight: 1.1 }}
              >
                {c.label}
              </span>
              <span className="mt-2 block font-mono text-[10px] text-[#6d6259]">
                {matched ? "you're playing it" : QUALITY_INTS[c.quality].length + " notes"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
