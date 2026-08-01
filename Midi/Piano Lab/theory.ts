export const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

export const KEYS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

export function pcOf(name: string): number {
  const i = SHARP.indexOf(name);
  return i >= 0 ? i : FLAT.indexOf(name);
}

export function noteName(midi: number, flats = false): string {
  return (flats ? FLAT : SHARP)[midi % 12];
}

export function fullName(midi: number, flats = false): string {
  return noteName(midi, flats) + (Math.floor(midi / 12) - 1);
}

export const INTERVALS = [
  "unison", "min 2nd", "maj 2nd", "min 3rd", "maj 3rd", "4th",
  "tritone", "5th", "min 6th", "maj 6th", "min 7th", "maj 7th",
];

/** Guitar-familiar shorthand for an interval in semitones (can exceed an octave). */
export function intervalLabel(semis: number): string {
  const oct = Math.floor(semis / 12);
  const base = INTERVALS[semis % 12];
  if (semis === 0) return "root";
  return oct > 0 ? `${base} +${oct}oct` : base;
}

type Template = { name: string; suffix: string; ints: number[] };

// Intervals from the root, in semitones, sorted.
const TEMPLATES: Template[] = [
  { name: "major", suffix: "", ints: [0, 4, 7] },
  { name: "minor", suffix: "m", ints: [0, 3, 7] },
  { name: "diminished", suffix: "dim", ints: [0, 3, 6] },
  { name: "augmented", suffix: "aug", ints: [0, 4, 8] },
  { name: "suspended 4th", suffix: "sus4", ints: [0, 5, 7] },
  { name: "suspended 2nd", suffix: "sus2", ints: [0, 2, 7] },
  { name: "power chord", suffix: "5", ints: [0, 7] },
  { name: "major 3rd shell", suffix: "(no 5)", ints: [0, 4] },
  { name: "minor 3rd shell", suffix: "m(no 5)", ints: [0, 3] },
  { name: "major 7th", suffix: "maj7", ints: [0, 4, 7, 11] },
  { name: "dominant 7th", suffix: "7", ints: [0, 4, 7, 10] },
  { name: "minor 7th", suffix: "m7", ints: [0, 3, 7, 10] },
  { name: "minor major 7th", suffix: "mMaj7", ints: [0, 3, 7, 11] },
  { name: "half-diminished", suffix: "m7b5", ints: [0, 3, 6, 10] },
  { name: "diminished 7th", suffix: "dim7", ints: [0, 3, 6, 9] },
  { name: "6th", suffix: "6", ints: [0, 4, 7, 9] },
  { name: "minor 6th", suffix: "m6", ints: [0, 3, 7, 9] },
  { name: "dominant 7th sus4", suffix: "7sus4", ints: [0, 5, 7, 10] },
  { name: "major 7th shell", suffix: "maj7 shell", ints: [0, 4, 11] },
  { name: "dominant shell", suffix: "7 shell", ints: [0, 4, 10] },
  { name: "minor 7th shell", suffix: "m7 shell", ints: [0, 3, 10] },
  { name: "add9", suffix: "add9", ints: [0, 2, 4, 7] },
  { name: "major 9th", suffix: "maj9", ints: [0, 2, 4, 7, 11] },
  { name: "dominant 9th", suffix: "9", ints: [0, 2, 4, 7, 10] },
  { name: "minor 9th", suffix: "m9", ints: [0, 2, 3, 7, 10] },
  { name: "dominant 7th b9", suffix: "7b9", ints: [0, 1, 4, 7, 10] },
  { name: "dominant 13th", suffix: "13", ints: [0, 2, 4, 7, 9, 10] },
];

export type Detected = {
  symbol: string;
  quality: string;
  rootPc: number;
  bassPc: number;
  inversion: string | null;
};

/** Detect the most plausible chord from sounding MIDI notes. */
export function detectChord(notes: number[], flats = false): Detected | null {
  if (notes.length < 2) return null;
  const sorted = [...notes].sort((a, b) => a - b);
  const bassPc = sorted[0] % 12;
  const pcs = [...new Set(sorted.map((n) => n % 12))].sort((a, b) => a - b);

  let best: { t: Template; root: number; score: number } | null = null;
  for (const root of pcs) {
    const rel = pcs.map((p) => (p - root + 12) % 12).sort((a, b) => a - b);
    for (const t of TEMPLATES) {
      if (t.ints.length !== rel.length) continue;
      if (t.ints.every((v, i) => v === rel[i])) {
        // Prefer readings where the bass is the root, and simpler templates.
        const score = (root === bassPc ? 100 : 0) - TEMPLATES.indexOf(t) * 0.1;
        if (!best || score > best.score) best = { t, root, score };
      }
    }
  }
  if (!best) return null;

  const names = flats ? FLAT : SHARP;
  const root = names[best.root];
  const degree = (bassPc - best.root + 12) % 12;
  const idx = best.t.ints.indexOf(degree);
  const inversion =
    best.root === bassPc
      ? null
      : idx === 1
        ? "1st inversion"
        : idx === 2
          ? "2nd inversion"
          : idx === 3
            ? "3rd inversion"
            : "slash voicing";
  const symbol =
    root + best.t.suffix + (best.root === bassPc ? "" : `/${names[bassPc]}`);
  return { symbol, quality: best.t.name, rootPc: best.root, bassPc, inversion };
}

// ---------- progressions ----------

export type ChordSpec = { degree: string; rootPc: number; quality: "maj" | "min" | "dim" | "maj7" | "m7" | "dom7"; label: string };

const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

const DIATONIC: { degree: string; step: number; quality: ChordSpec["quality"] }[] = [
  { degree: "I", step: 0, quality: "maj" },
  { degree: "ii", step: 1, quality: "min" },
  { degree: "iii", step: 2, quality: "min" },
  { degree: "IV", step: 3, quality: "maj" },
  { degree: "V", step: 4, quality: "maj" },
  { degree: "vi", step: 5, quality: "min" },
  { degree: "vii", step: 6, quality: "dim" },
];

export const QUALITY_INTS: Record<ChordSpec["quality"], number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  dim: [0, 3, 6],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
};

const SUFFIX: Record<ChordSpec["quality"], string> = {
  maj: "", min: "m", dim: "dim", maj7: "maj7", m7: "m7", dom7: "7",
};

export function chordInKey(keyPc: number, degree: string, flats: boolean): ChordSpec {
  const d = DIATONIC.find((x) => x.degree === degree.replace("7", "")) ?? DIATONIC[0];
  const rootPc = (keyPc + MAJOR_SCALE[d.step]) % 12;
  let quality = d.quality;
  if (degree.endsWith("7")) {
    quality = d.quality === "maj" ? (d.degree === "V" ? "dom7" : "maj7") : d.quality === "min" ? "m7" : "dim";
  }
  const names = flats ? FLAT : SHARP;
  return { degree, rootPc, quality, label: names[rootPc] + SUFFIX[quality] };
}

export type Progression = { name: string; degrees: string[]; note: string };

export const PROGRESSIONS: Progression[] = [
  { name: "Four chords", degrees: ["I", "V", "vi", "IV"], note: "The pop workhorse — same shape as G–D–Em–C on guitar." },
  { name: "Doo-wop / 50s", degrees: ["I", "vi", "IV", "V"], note: "Sweet and nostalgic. Great for practising smooth voice-leading." },
  { name: "Jazz turnaround", degrees: ["ii7", "V7", "I7", "I7"], note: "ii–V–I. Learn this with shell voicings first (root + 3rd + 7th)." },
  { name: "Andalusian", degrees: ["vi", "V", "IV", "V"], note: "Descending, flamenco-flavoured. Feels like Am–G–F–E on guitar." },
  { name: "Sensitive", degrees: ["vi", "IV", "I", "V"], note: "Same four chords, rotated — proves rotation changes everything." },
  { name: "Canon", degrees: ["I", "V", "vi", "iii"], note: "Pachelbel's engine. Keep the top voice stepping down." },
  { name: "Minor climb", degrees: ["vi", "iii", "IV", "I"], note: "Moody verses; resolve up to I for the chorus lift." },
  { name: "Backdoor", degrees: ["IV", "V", "I", "vi"], note: "Starting away from I makes the arrival feel earned." },
];

// ---------- voicings ----------

export type Voicing = { name: string; how: string; notes: number[] };

/** Build voicings for a chord, centred around C4 (midi 60). */
export function voicings(rootPc: number, quality: ChordSpec["quality"]): Voicing[] {
  const ints = QUALITY_INTS[quality];
  const root = 48 + rootPc; // C3 octave
  const closed = ints.map((i) => root + 12 + i);
  const seventh = ints.length > 3 ? ints[3] : null;
  const third = ints[1];
  const fifth = ints[2];

  const out: Voicing[] = [
    { name: "Closed", how: "Stacked as written — everything inside one octave. Start here.", notes: closed },
    {
      name: "1st inversion",
      how: "3rd in the bass. Lets you move between chords with tiny hand shifts.",
      notes: [root + 12 + third, root + 12 + fifth, root + 24, ...(seventh !== null ? [root + 12 + seventh] : [])].sort((a, b) => a - b),
    },
    {
      name: "Spread (left/right split)",
      how: "Root in the left hand, upper notes in the right. The standard singer-songwriter grip.",
      notes: [root, root + 12 + third, root + 12 + fifth, ...(seventh !== null ? [root + 12 + seventh] : [])].sort((a, b) => a - b),
    },
  ];

  if (seventh !== null) {
    out.push({
      name: "Shell",
      how: "Root, 3rd, 7th — no 5th. The jazz starter voicing; three fingers, all the flavour.",
      notes: [root, root + 12 + third, root + 12 + seventh],
    });
    out.push({
      name: "Rootless",
      how: "3rd, 5th, 7th only. Sounds floating and modern; the bass implies the root.",
      notes: [root + 12 + third, root + 12 + fifth, root + 12 + seventh],
    });
  } else {
    out.push({
      name: "Open (guitar-ish)",
      how: "5th moved below the root, wide gaps — the piano cousin of an open guitar chord.",
      notes: [root, root + 7, root + 12 + third, root + 24],
    });
  }
  return out;
}

/** How a guitarist already knows this chord. */
export function guitarBridge(rootPc: number, quality: ChordSpec["quality"], flats: boolean): string {
  const names = flats ? FLAT : SHARP;
  const shape = ["maj", "maj7", "dom7"].includes(quality) ? "major-family" : quality === "dim" ? "diminished" : "minor-family";
  const strings = QUALITY_INTS[quality].length;
  return `${names[rootPc]} ${shape} — on guitar you'd grab ${strings === 3 ? "a triad shape" : "a 7th shape"} and let the fretboard order the notes. On keys you choose the order: that choice is the voicing.`;
}
