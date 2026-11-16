import { KEYS } from "../theory";
import { buildChord, VIBES, type Vibe } from "../vibes";

type Props = {
  vibe: Vibe;
  setVibeId: (id: string) => void;
  keyName: string;
  keyPc: number;
  setKeyName: (k: string) => void;
  chordIndex: number | null;
  setChordIndex: (i: number) => void;
  riff: boolean;
  setRiff: (v: boolean) => void;
  flats: boolean;
  onAudition: (notes: number[]) => void;
  onPlayLoop: () => void;
};

export default function VibeLab({
  vibe,
  setVibeId,
  keyName,
  keyPc,
  setKeyName,
  chordIndex,
  setChordIndex,
  riff,
  setRiff,
  flats,
  onAudition,
  onPlayLoop,
}: Props) {
  const built = vibe.chords.map((c) => buildChord(keyPc, c, flats));

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#e8442a]">
            Start from the feeling
          </p>
          <h2
            className="mt-1 text-[#f4ece0]"
            style={{ fontFamily: "Fraunces, serif", fontSize: "2rem" }}
          >
            Chords by vibe
          </h2>
          <p className="mt-2 max-w-2xl font-mono text-[11px] leading-relaxed text-[#9d9084]">
            Pick a mood, then pick a chord. The keys light up on the keyboard above with
            the finger to use on each one.
          </p>
        </div>
        <label className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#6d6259]">
          Higher / lower
          <select
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            className="rounded-sm border border-[#4a423b] bg-[#141110] px-2 py-1.5 font-mono text-[11px] tracking-normal text-[#f4ece0]"
          >
            {KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {VIBES.map((v) => {
          const on = v.id === vibe.id;
          return (
            <button
              key={v.id}
              onClick={() => {
                setVibeId(v.id);
                setChordIndex(0);
              }}
              className={`rounded-sm px-3 py-2 font-mono text-[11px] tracking-[0.06em] transition-colors ${
                on
                  ? "bg-[#e8442a] text-[#100d0c]"
                  : "border border-[#2a2320] text-[#c9bcae] hover:border-[#9d9084]"
              }`}
            >
              {v.name}
            </button>
          );
        })}
      </div>

      <div className="mt-6 rounded-sm border border-[#2a2320] bg-[#141110] p-6">
        <p
          className="text-[#f4ece0]"
          style={{ fontFamily: "Fraunces, serif", fontSize: "1.25rem" }}
        >
          {vibe.tagline}
        </p>
        <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#9d9084]">
          {vibe.heardIn}
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            onClick={onPlayLoop}
            className="rounded-sm bg-[#f4ece0] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#100d0c] transition-colors hover:bg-[#e8442a]"
          >
            ▶ Hear all of them
          </button>
          <button
            onClick={() => setRiff(!riff)}
            className={`rounded-sm px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors ${
              riff
                ? "bg-[#f6ecd0] text-[#100d0c]"
                : "border border-[#4a423b] text-[#c9bcae] hover:border-[#9d9084]"
            }`}
          >
            {riff ? "Hide the safe keys" : "Show safe keys to riff on"}
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {built.map((c, i) => {
            const on = chordIndex === i;
            return (
              <button
                key={i}
                onClick={() => {
                  setChordIndex(i);
                  onAudition([c.bass, ...c.right]);
                }}
                className={`rounded-sm border p-4 text-left transition-colors ${
                  on
                    ? "border-[#2fbfa2] bg-[#16211e]"
                    : "border-[#2a2320] bg-[#0f0c0b] hover:border-[#4a423b]"
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className="text-[#f4ece0]"
                    style={{ fontFamily: "Fraunces, serif", fontSize: "1.5rem" }}
                  >
                    {c.label}
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#6d6259]">
                    {i + 1} of {built.length}
                  </span>
                </div>
                <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#9d9084]">
                  {c.feel}
                </p>
                <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-[#2fbfa2]">
                  {on ? "▲ shown on keyboard" : "tap to see the keys"}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-8 grid gap-6 border-t border-[#2a2320] pt-6 md:grid-cols-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#e8442a]">
              Riffing over it
            </p>
            <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#9d9084]">
              {vibe.scale.tip}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#e8442a]">
              The groove
            </p>
            <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#9d9084]">
              {vibe.groove}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#e8442a]">
              Guitar translation
            </p>
            <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#9d9084]">
              {vibe.guitarBridge}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
