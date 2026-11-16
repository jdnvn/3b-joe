import { FLAT, SHARP } from "./theory";

/**
 * Vibe-first chord library: you pick a feel, it hands you the keys.
 * Chords are stored as semitone offsets from the chosen key's root, so the
 * whole set transposes by changing one number.
 */
export type VibeChord = {
  /** Semitones above the key's root. */
  rootOffset: number;
  /** Chord symbol suffix appended to the root note name. */
  suffix: string;
  /** Semitones above this chord's own root. */
  ints: number[];
  /** Plain-language description of what this chord does to the ear. */
  feel: string;
};

export type Vibe = {
  id: string;
  name: string;
  tagline: string;
  /** Where a listener has heard this sound before, in feel terms. */
  heardIn: string;
  chords: VibeChord[];
  scale: { name: string; ints: number[]; tip: string };
  groove: string;
  guitarBridge: string;
};

export const VIBES: Vibe[] = [
  {
    id: "smoky-jazz",
    name: "Smoky jazz bar",
    tagline: "Warm, wandering, a little unresolved. Late night with a drink.",
    heardIn: "The piano behind a slow standard — chords that never quite sit still.",
    chords: [
      { rootOffset: 2, suffix: "m9", ints: [0, 3, 10, 14], feel: "Leaning forward, asking a question." },
      { rootOffset: 7, suffix: "13", ints: [0, 4, 10, 14, 21], feel: "The tension. Everything wants to fall from here." },
      { rootOffset: 0, suffix: "maj9", ints: [0, 4, 11, 14], feel: "Home, but glossy — not a plain major chord." },
      { rootOffset: 9, suffix: "m7", ints: [0, 3, 7, 10], feel: "A soft landing that keeps the loop turning." },
    ],
    scale: {
      name: "Seven safe notes",
      ints: [0, 2, 4, 5, 7, 9, 11],
      tip: "Any highlighted key works over all four chords. Wander slowly and stop on whichever one sounds nicest.",
    },
    groove: "Left hand hits the chord and lets it ring. Right hand plays two or three notes, slightly late — like you're dragging behind on purpose.",
    guitarBridge: "That lazy jazz-blues turnaround feel. On guitar you'd be using barre shapes up the neck.",
  },
  {
    id: "dreamy",
    name: "Dreamy / floating",
    tagline: "Open, hazy, no gravity. Nothing resolves, nothing needs to.",
    heardIn: "Ambient intros, film montages, the part of a song where time stops.",
    chords: [
      { rootOffset: 0, suffix: "sus2", ints: [0, 2, 7], feel: "Neither happy nor sad — it refuses to pick a mood." },
      { rootOffset: 5, suffix: "add9", ints: [0, 4, 7, 14], feel: "Bright, with a sparkle on top." },
      { rootOffset: 9, suffix: "m(add9)", ints: [0, 3, 7, 14], feel: "Wistful. Same sparkle, sadder underneath." },
      { rootOffset: 7, suffix: "sus2", ints: [0, 2, 7], feel: "Undecided again, so the loop floats instead of finishing." },
    ],
    scale: {
      name: "Five safe notes",
      ints: [0, 2, 4, 7, 9],
      tip: "Only five keys light up and none of them can sound wrong. Best place to start messing about.",
    },
    groove: "Hold each chord for a slow count of four. Let your right hand trickle single notes down from the top, no particular rhythm.",
    guitarBridge: "This is what happens when you let open strings ring through a chord.",
  },
  {
    id: "sad-pretty",
    name: "Sad but pretty",
    tagline: "Aching rather than gloomy. The one that makes people go quiet.",
    heardIn: "The second verse of a ballad, played on a slightly out-of-tune upright.",
    chords: [
      { rootOffset: 9, suffix: "m7", ints: [0, 3, 7, 10], feel: "Sad, but soft rather than heavy." },
      { rootOffset: 5, suffix: "maj7", ints: [0, 4, 7, 11], feel: "Bittersweet — lovely and a bit unfinished at once." },
      { rootOffset: 0, suffix: "maj7", ints: [0, 4, 7, 11], feel: "Home, but wistful about it." },
      { rootOffset: 7, suffix: "sus4", ints: [0, 5, 7], feel: "A held breath before it all starts again." },
    ],
    scale: {
      name: "Five safe notes, the sad set",
      ints: [9, 0, 2, 4, 7],
      tip: "The same five you'd noodle on for a sad guitar solo. Play them one at a time and let each one sit.",
    },
    groove: "Roll each chord from the bottom up instead of stamping it down. Leave a full beat of silence before the next one.",
    guitarBridge: "You have almost certainly strummed this exact set of four chords.",
  },
  {
    id: "gospel",
    name: "Gospel / soulful",
    tagline: "Rich, uplifting, full of movement between the chords.",
    heardIn: "Hands lifting at the end of a chorus. Organ, choir, big resolution.",
    chords: [
      { rootOffset: 0, suffix: "6", ints: [0, 4, 7, 9], feel: "Happy, but sweeter and older-sounding than a plain major." },
      { rootOffset: 5, suffix: "maj7", ints: [0, 4, 7, 11], feel: "The lift. Like a deep breath in." },
      { rootOffset: 2, suffix: "m7", ints: [0, 3, 7, 10], feel: "Winds up ready to go home." },
      { rootOffset: 7, suffix: "7sus4", ints: [0, 5, 7, 10], feel: "Maximum anticipation — the big hang before the landing." },
    ],
    scale: {
      name: "Seven safe notes plus one spicy extra",
      ints: [0, 2, 3, 4, 5, 7, 9, 11],
      tip: "There's one extra key here that sounds bluesy and slightly wrong. Slide off it onto the key just above — that's the whole gospel flavour.",
    },
    groove: "Left hand plays low and loud. Right hand hits the chord twice per beat, short and tight.",
    guitarBridge: "That suspended hang is the same trick as strumming a sus chord one beat before resolving it.",
  },
  {
    id: "neo-soul",
    name: "Funky / neo-soul",
    tagline: "Loose, laid-back, thick chords over a pocket.",
    heardIn: "A drummer playing slightly late while keys stab in the gaps.",
    chords: [
      { rootOffset: 4, suffix: "m9", ints: [0, 3, 10, 14], feel: "Cool and shadowy. The whole style lives in this one." },
      { rootOffset: 9, suffix: "13", ints: [0, 4, 10, 14, 21], feel: "Funky and bright, with a bit of bite." },
      { rootOffset: 2, suffix: "m11", ints: [0, 3, 10, 17], feel: "Wide and unbothered. Barely a chord, more of a wash." },
    ],
    scale: {
      name: "Seven safe notes, cool not sad",
      ints: [0, 2, 3, 5, 7, 9, 10],
      tip: "Play these in short two-note jabs rather than long runs.",
    },
    groove: "Hit the chord a hair after the beat, every time, and lift your hands off fast. The gaps are the funk.",
    guitarBridge: "Same job as those tight muted funk shapes you'd play high up the neck.",
  },
  {
    id: "lofi",
    name: "Lo-fi chill",
    tagline: "Soft, looping, nothing urgent. Study-at-2am music.",
    heardIn: "A four-chord loop with vinyl crackle over the top.",
    chords: [
      { rootOffset: 0, suffix: "maj7", ints: [0, 4, 7, 11], feel: "Mellow home base." },
      { rootOffset: 9, suffix: "m7", ints: [0, 3, 7, 10], feel: "Soft dip into sadness." },
      { rootOffset: 2, suffix: "m7", ints: [0, 3, 7, 10], feel: "Keeps drifting sideways." },
      { rootOffset: 7, suffix: "7", ints: [0, 4, 7, 10], feel: "Gentle nudge back to the start." },
    ],
    scale: {
      name: "Five safe notes",
      ints: [0, 2, 4, 7, 9],
      tip: "Play these one at a time, slowly, high up the keyboard. That's the entire lo-fi melody sound.",
    },
    groove: "Loop all four at walking pace with the same rhythm every time. Boring is correct here.",
    guitarBridge: "The same four chords as a thousand acoustic songs, just softened.",
  },
  {
    id: "cinematic",
    name: "Cinematic / epic",
    tagline: "Wide, serious, building. Trailer music.",
    heardIn: "Strings swelling before something big happens.",
    chords: [
      { rootOffset: 9, suffix: "m", ints: [0, 3, 7], feel: "Stark and determined. Only three keys — that's the point." },
      { rootOffset: 5, suffix: "", ints: [0, 4, 7], feel: "Opens up. First glimpse of hope." },
      { rootOffset: 0, suffix: "", ints: [0, 4, 7], feel: "Solid ground." },
      { rootOffset: 7, suffix: "", ints: [0, 4, 7], feel: "The push. Go round again, louder." },
    ],
    scale: {
      name: "Seven safe notes, the dark set",
      ints: [9, 11, 0, 2, 4, 5, 7],
      tip: "Play the tune with both hands on the same note, far apart from each other. That's the epic sound — not fancier chords.",
    },
    groove: "Hold each chord for a slow count of four and get louder as you go round. Keep your hands far apart.",
    guitarBridge: "The most-strummed four chords on earth. On keys the drama comes from how far apart your hands are.",
  },
  {
    id: "tense",
    name: "Tense / unsettling",
    tagline: "Wrong on purpose. Something is about to happen.",
    heardIn: "The scene before the jump scare.",
    chords: [
      { rootOffset: 11, suffix: "dim7", ints: [0, 3, 6, 9], feel: "Pure unease. Evenly spaced, so your ear can't find home." },
      { rootOffset: 2, suffix: "m7b5", ints: [0, 3, 6, 10], feel: "Hollow and anxious." },
      { rootOffset: 8, suffix: "aug", ints: [0, 4, 8], feel: "Uncanny and floating — cartoon menace." },
      { rootOffset: 7, suffix: "7b9", ints: [0, 4, 10, 13], feel: "Snarling. Points back home in the most dramatic way possible." },
    ],
    scale: {
      name: "Eight notes, all bunched together",
      ints: [0, 1, 3, 4, 6, 7, 9, 10],
      tip: "Lots of keys right next to each other. Run up two or three at a time — it should feel slippery.",
    },
    groove: "Play very quietly, single stabs with long gaps between them. Loud ruins it; restraint is the tension.",
    guitarBridge: "These are the shapes that sound broken until they land somewhere. Same trick, more fingers.",
  },
];

export type BuiltChord = {
  label: string;
  /** Left-hand note (the low root you hold down). */
  bass: number;
  /** Right-hand notes, ascending. */
  right: number[];
  /** Right-hand finger numbers, 1 = thumb, matching `right`. */
  fingers: number[];
  feel: string;
};

const FINGERS: Record<number, number[]> = {
  1: [1],
  2: [1, 5],
  3: [1, 3, 5],
  4: [1, 2, 3, 5],
  5: [1, 2, 3, 4, 5],
};

export function buildChord(keyPc: number, chord: VibeChord, flats: boolean): BuiltChord {
  const rootPc = (keyPc + chord.rootOffset) % 12;
  return shapeToKeys(rootPc, chord.ints, chord.suffix, chord.feel, flats);
}

/** Turn a root + a set of intervals into the exact keys and fingers to use. */
export function shapeToKeys(
  rootPc: number,
  ints: number[],
  suffix: string,
  feel: string,
  flats: boolean,
): BuiltChord {
  let base = 60 + rootPc;
  if (base + Math.max(...ints) > 84) base -= 12;
  const right = ints.map((i) => base + i).sort((a, b) => a - b);
  return {
    label: (flats ? FLAT : SHARP)[rootPc] + suffix,
    bass: right[0] - 12,
    right,
    fingers: FINGERS[right.length] ?? right.map(() => 1),
    feel,
  };
}

/**
 * The shapes a guitarist already owns, so they can be located on a keyboard.
 * `feel` describes the chord in playing terms rather than theory terms.
 */
export type GuitarChord = { name: string; rootPc: number; ints: number[]; suffix: string; feel: string };

export const GUITAR_CHORDS: GuitarChord[] = [
  { name: "G", rootPc: 7, suffix: "", ints: [0, 4, 7], feel: "Big, open and happy." },
  { name: "C", rootPc: 0, suffix: "", ints: [0, 4, 7], feel: "The plain happy one. All white keys." },
  { name: "D", rootPc: 2, suffix: "", ints: [0, 4, 7], feel: "Bright and punchy." },
  { name: "A", rootPc: 9, suffix: "", ints: [0, 4, 7], feel: "Happy, a bit brasher than C." },
  { name: "E", rootPc: 4, suffix: "", ints: [0, 4, 7], feel: "The loud one. Rock's home chord." },
  { name: "F", rootPc: 5, suffix: "", ints: [0, 4, 7], feel: "The barre chord that hurt to learn. Easy here." },
  { name: "Em", rootPc: 4, suffix: "m", ints: [0, 3, 7], feel: "Sad and easy. Usually the first minor you learn." },
  { name: "Am", rootPc: 9, suffix: "m", ints: [0, 3, 7], feel: "Sad. All white keys." },
  { name: "Dm", rootPc: 2, suffix: "m", ints: [0, 3, 7], feel: "Sad and a bit serious." },
  { name: "G7", rootPc: 7, suffix: "7", ints: [0, 4, 7, 10], feel: "Happy but restless — wants to land on C." },
  { name: "E7", rootPc: 4, suffix: "7", ints: [0, 4, 7, 10], feel: "Bluesy and swaggering." },
  { name: "A7", rootPc: 9, suffix: "7", ints: [0, 4, 7, 10], feel: "Bluesy. The 12-bar workhorse." },
  { name: "Dsus4", rootPc: 2, suffix: "sus4", ints: [0, 5, 7], feel: "Held and undecided. Great before landing on D." },
  { name: "Cadd9", rootPc: 0, suffix: "add9", ints: [0, 4, 7, 14], feel: "C with a shimmer on top. Every 90s acoustic song." },
];

/** Pitch classes of a vibe's riffing scale, in the chosen key. */
export function scalePcs(keyPc: number, ints: number[]): number[] {
  return ints.map((i) => (keyPc + i) % 12);
}
