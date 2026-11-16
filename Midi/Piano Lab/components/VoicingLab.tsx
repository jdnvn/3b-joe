import { fullName, guitarBridge, voicings, type ChordSpec } from "../theory";

export default function VoicingLab({
  chord,
  flats,
  onAudition,
  onHover,
}: {
  chord: ChordSpec | null;
  flats: boolean;
  onAudition: (notes: number[]) => void;
  onHover: (notes: number[] | null) => void;
}) {
  return (
    <section>
      <h2
        className="text-[#f4ece0]"
        style={{ fontFamily: "Fraunces, serif", fontSize: "1.9rem", lineHeight: 1 }}
      >
        Voicings
      </h2>
      {!chord ? (
        <p className="mt-3 font-mono text-[11px] text-[#9d9084]">
          Pick a chord above (or play one) to see ways to spread it across both hands.
        </p>
      ) : (
        <>
          <p className="mt-3 max-w-2xl font-mono text-[11px] leading-relaxed text-[#c9bcae]">
            {guitarBridge(chord.rootPc, chord.quality, flats)}
          </p>
          <div className="mt-6 space-y-2">
            {voicings(chord.rootPc, chord.quality).map((v) => (
              <button
                key={v.name}
                onClick={() => onAudition(v.notes)}
                onMouseEnter={() => onHover(v.notes)}
                onMouseLeave={() => onHover(null)}
                className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-2 border-b border-[#2a2320] py-3 text-left transition-colors hover:border-[#e8442a]"
              >
                <span className="w-40 shrink-0 font-mono text-xs uppercase tracking-[0.16em] text-[#e8442a]">
                  {v.name}
                </span>
                <span className="flex shrink-0 gap-1">
                  {v.notes.map((n) => (
                    <span
                      key={n}
                      className="rounded-sm bg-[#f4ece0]/8 px-1.5 py-0.5 font-mono text-[11px] text-[#f4ece0]"
                    >
                      {fullName(n, flats)}
                    </span>
                  ))}
                </span>
                <span className="flex-1 font-mono text-[11px] leading-relaxed text-[#9d9084]">
                  {v.how}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-[#6d6259]">
            Click a row to hear it · hover to see it on the keys
          </p>
        </>
      )}
    </section>
  );
}
