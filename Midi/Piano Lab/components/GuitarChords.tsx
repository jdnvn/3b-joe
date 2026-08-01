import { GUITAR_CHORDS, shapeToKeys } from "../vibes";

type Props = {
  selected: number | null;
  setSelected: (i: number) => void;
  flats: boolean;
  onAudition: (notes: number[]) => void;
};

/** Locates the guitar shapes a player already knows on the piano keyboard. */
export default function GuitarChords({ selected, setSelected, flats, onAudition }: Props) {
  const active = selected === null ? null : GUITAR_CHORDS[selected];

  return (
    <section>
      <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#e8442a]">
        You already know these
      </p>
      <h2
        className="mt-1 text-[#f4ece0]"
        style={{ fontFamily: "Fraunces, serif", fontSize: "2rem" }}
      >
        Guitar chords, on keys
      </h2>
      <p className="mt-2 max-w-2xl font-mono text-[11px] leading-relaxed text-[#9d9084]">
        Tap a chord you can play on guitar and it lights up on the keyboard above. Same
        chord, same sound — you're just finding it with fingers instead of frets.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {GUITAR_CHORDS.map((g, i) => {
          const on = selected === i;
          return (
            <button
              key={g.name}
              onClick={() => {
                setSelected(i);
                const built = shapeToKeys(g.rootPc, g.ints, g.suffix, g.feel, flats);
                onAudition([built.bass, ...built.right]);
              }}
              className={`min-w-16 rounded-sm px-3 py-2 text-center transition-colors ${
                on
                  ? "bg-[#2fbfa2] text-[#0b0908]"
                  : "border border-[#2a2320] text-[#c9bcae] hover:border-[#9d9084]"
              }`}
              style={{ fontFamily: "Fraunces, serif", fontSize: "1.1rem" }}
            >
              {g.name}
            </button>
          );
        })}
      </div>

      {active && (
        <p className="mt-4 font-mono text-[11px] leading-relaxed text-[#c9bcae]">
          <span className="text-[#2fbfa2]">{active.name}</span> — {active.feel}
        </p>
      )}
    </section>
  );
}
