import { useEffect, useMemo, useState } from "react";
import { passages, SECTIONS, type Passage } from "./passages";

const ink = "text-[#1b1712]";

function SectionChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`font-mono-cat text-[11px] tracking-wide uppercase px-2.5 py-1 border transition-colors duration-150 ${
        active
          ? "bg-[#1b1712] text-[#f3ecdb] border-[#1b1712]"
          : "border-[#1b1712]/40 text-[#4a4237] hover:border-[#1b1712] hover:text-[#1b1712]"
      }`}
    >
      {label}
    </button>
  );
}

export default function App() {
  const [section, setSection] = useState<string | null>(null);
  const [index, setIndex] = useState(0);

  const list = useMemo<Passage[]>(
    () => (section ? passages.filter((p) => p.section === section) : passages),
    [section],
  );
  const current = list[Math.min(index, list.length - 1)];

  const go = (delta: number) =>
    setIndex((i) => (i + delta + list.length) % list.length);
  const shuffle = () => setIndex(Math.floor(Math.random() * list.length));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === " ") {
        e.preventDefault();
        shuffle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [list.length]);

  useEffect(() => {
    document.title = "Whole Earth Reader — access to tools";
  }, []);

  return (
    <div className={`paper-grain min-h-screen ${ink}`}>
      <div className="max-w-4xl mx-auto px-5 sm:px-8 py-8">
        {/* Masthead */}
        <header className="border-b-4 rule pb-4">
          <p className="font-mono-cat text-[11px] uppercase tracking-[0.25em] text-[#4a4237]">
            Selected passages · 1968 – 1974
          </p>
          <h1 className="font-display font-black text-4xl sm:text-6xl leading-none mt-1">
            Whole Earth Reader
          </h1>
          <p className="font-display italic text-lg text-[#4a4237] mt-1">
            access to tools — without reading all the old PDFs
          </p>
        </header>

        {/* Section index */}
        <nav className="flex flex-wrap gap-1.5 py-4 border-b rule/30">
          <SectionChip
            label={`All (${passages.length})`}
            active={section === null}
            onClick={() => {
              setSection(null);
              setIndex(0);
            }}
          />
          {SECTIONS.map((s) => (
            <SectionChip
              key={s}
              label={s}
              active={section === s}
              onClick={() => {
                setSection(s);
                setIndex(0);
              }}
            />
          ))}
        </nav>

        {/* Reader */}
        <main className="py-10 sm:py-14 min-h-[46vh] flex flex-col justify-center">
          <div key={current.id} className="rise-in">
            <p className="font-mono-cat text-[11px] uppercase tracking-[0.2em] text-[#b34a1f]">
              {current.section} · {current.year}
            </p>
            <blockquote
              className={`font-display mt-4 leading-snug ${
                current.text.length < 90
                  ? "text-4xl sm:text-6xl font-semibold"
                  : current.text.length < 260
                    ? "text-2xl sm:text-4xl font-medium"
                    : "text-xl sm:text-2xl font-normal"
              }`}
            >
              {current.text}
            </blockquote>
            <div className="mt-6 border-l-2 border-[#b34a1f] pl-4">
              <p className="text-lg font-semibold">{current.attribution}</p>
              <p className="text-[#4a4237] italic">{current.source}</p>
              {current.note && (
                <p className="font-mono-cat text-[12px] text-[#4a4237] mt-2 max-w-xl">
                  ☞ {current.note}
                </p>
              )}
            </div>
          </div>
        </main>

        {/* Controls */}
        <footer className="border-t-4 rule pt-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => go(-1)}
              className="font-mono-cat text-sm border border-[#1b1712] px-4 py-2 hover:bg-[#1b1712] hover:text-[#f3ecdb] transition-colors"
            >
              ← Prev
            </button>
            <button
              onClick={() => go(1)}
              className="font-mono-cat text-sm border border-[#1b1712] px-4 py-2 hover:bg-[#1b1712] hover:text-[#f3ecdb] transition-colors"
            >
              Next →
            </button>
            <button
              onClick={shuffle}
              className="font-mono-cat text-sm bg-[#b34a1f] text-[#f3ecdb] px-4 py-2 hover:bg-[#8f3a17] transition-colors"
            >
              Shuffle
            </button>
          </div>
          <p className="font-mono-cat text-[11px] text-[#4a4237] uppercase tracking-wider">
            {index % list.length + 1} / {list.length} · ←/→ keys · space to shuffle
          </p>
        </footer>

        <p className="font-mono-cat text-[10px] text-[#4a4237]/80 mt-6 leading-relaxed">
          Curated from the Whole Earth Catalog (1968–71), The Last Whole Earth
          Catalog (1971), and the Whole Earth Epilog (1974). Entries marked as a
          “distillation” paraphrase a section's spirit rather than quote it
          verbatim.
        </p>
      </div>
    </div>
  );
}
