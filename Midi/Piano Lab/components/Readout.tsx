import { fullName, intervalLabel, type Detected } from "../theory";

export default function Readout({
  notes,
  flats,
  detected,
}: {
  notes: number[];
  flats: boolean;
  detected: Detected | null;
}) {
  const sorted = [...notes].sort((a, b) => a - b);
  const bass = sorted[0];

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#e8442a]">Chord</p>
        <p
          className="mt-2 leading-none text-[#f4ece0]"
          style={{ fontFamily: "Fraunces, serif", fontSize: "clamp(2.5rem,6vw,4.5rem)" }}
        >
          {detected ? detected.symbol : sorted.length === 1 ? fullName(sorted[0], flats) : "—"}
        </p>
        <p className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-[#9d9084]">
          {detected
            ? [detected.quality, detected.inversion].filter(Boolean).join(" · ")
            : sorted.length
              ? "single note — add a 3rd and a 5th"
              : "play something"}
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#3ad0c0]">Notes held</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {sorted.length === 0 && <span className="font-mono text-xs text-[#6d6259]">silence</span>}
            {sorted.map((n) => (
              <span
                key={n}
                className="rounded-sm border border-[#f4ece0]/20 bg-[#f4ece0]/5 px-2 py-1 font-mono text-xs text-[#f4ece0]"
              >
                {fullName(n, flats)}
              </span>
            ))}
          </div>
        </div>
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#3ad0c0]">
            Intervals from the bottom
          </p>
          <ul className="mt-2 space-y-1">
            {sorted.length < 2 && <li className="font-mono text-xs text-[#6d6259]">—</li>}
            {sorted.slice(1).map((n) => (
              <li key={n} className="flex items-baseline gap-3 font-mono text-xs text-[#c9bcae]">
                <span className="w-14 text-[#f4ece0]">{fullName(n, flats)}</span>
                <span className="flex-1 border-b border-dotted border-[#4a423b]" />
                <span>{intervalLabel(n - bass)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

