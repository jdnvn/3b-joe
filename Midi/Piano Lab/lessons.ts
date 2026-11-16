/**
 * A short path that builds a working mental model of the keyboard. Each lesson
 * states one idea, gives one thing to play, and is marked done by listening to
 * what actually gets played rather than by clicking "next".
 */
export type Lesson = {
  id: string;
  title: string;
  /** The one idea, in a sentence. */
  big: string;
  points: string[];
  task: string;
  /** Shown when they're stuck. */
  hint: string;
  /** Pitch classes to ghost on the keyboard while this lesson is open. */
  show?: number[];
} & (
  | { kind: "pcs"; pcs: number[] }
  | { kind: "sequence"; sequence: number[][] }
  | { kind: "hands" }
  | { kind: "onsets"; onsets: number }
  | { kind: "riff"; safe: number[] }
);

export const LESSONS: Lesson[] = [
  {
    id: "layout",
    title: "The keyboard is one pattern, over and over",
    big: "There are only twelve keys. Everything past that is the same twelve again, higher up.",
    points: [
      "The black keys come in groups of two and three. That's your map — it's how you know where you are without reading anything.",
      "The white key immediately to the left of any group of TWO black keys is a C.",
      "Same note, different octave, means the same letter and the same feeling — just higher or lower. On guitar it's the same as the same note on two different strings.",
    ],
    task: "Find any C and play it. There are several — any of them counts.",
    hint: "Look for two black keys sitting together. The white key just to the left of that pair is C.",
    kind: "pcs",
    pcs: [0],
    show: [0],
  },
  {
    id: "hands",
    title: "Your two hands do two different jobs",
    big: "Left hand says which chord it is. Right hand says what the chord sounds like.",
    points: [
      "On guitar one hand frets and one hand strums, and you get one block of sound. On piano each hand makes its own sound, so you have to give each one a job.",
      "Almost all beginner piano is: left hand plays one low note and holds it, right hand plays the chord or the tune above it.",
      "That's it. That's the whole division of labour, and it doesn't change as you get better — it just gets busier.",
    ],
    task: "Hold one low note with your left hand, and at the same time play two or more notes higher up with your right.",
    hint: "Any notes at all. The point is the split — low and alone on the left, a couple of notes together on the right.",
    kind: "hands",
  },
  {
    id: "triad",
    title: "A chord is 'skip a key, skip a key'",
    big: "Play a white key, skip the next, play the next, skip one, play the next. That's a chord.",
    points: [
      "Three notes, each one two white keys up from the last. Your thumb, middle finger and little finger land on them naturally.",
      "On guitar a chord is a shape you memorise. Here it's a rule you can apply anywhere — that's the thing that makes piano easier than it looks.",
      "Starting on C, skipping gives you C, E, G. That's a C chord — the same chord as when you strum C on guitar.",
    ],
    task: "Play C, E and G together with your right hand.",
    hint: "Find C. Skip D, play E. Skip F, play G. Thumb, middle, little finger.",
    kind: "pcs",
    pcs: [0, 4, 7],
    show: [0, 4, 7],
  },
  {
    id: "happy-sad",
    title: "Happy or sad is one key, one step",
    big: "Move the middle note of the chord down by one key and the chord turns sad.",
    points: [
      "C, E, G sounds resolved and bright. Slide that E down one key to the black key next to it and you get C, Eb, G — the same chord, now sad.",
      "That's the whole difference between major and minor. One note, one step. Nothing else moves.",
      "Your ear already knows this from guitar — it's the difference between E and Em. Now you can see it.",
    ],
    task: "Play C, then the black key just below E, then G — all together.",
    hint: "Keep your thumb on C and your little finger on G. Just slide the middle finger down one key onto the black note.",
    kind: "pcs",
    pcs: [0, 3, 7],
    show: [0, 3, 7],
  },
  {
    id: "move-it",
    title: "The same shape works everywhere",
    big: "Keep the hand shape, start it on a different key, and you've got a different chord for free.",
    points: [
      "'Skip a key, skip a key' isn't about C. Start it on F and you get F, A, C. Start it on G and you get G, B, D.",
      "So you don't learn 24 chords. You learn one move and slide it around — much closer to how a capo works than how guitar shapes work.",
      "Careful: sometimes the skip lands on a black key. Let your ear decide — if it sounds bright it's the happy version, if it sounds dark it's the sad one.",
    ],
    task: "Play an F chord (F, A, C), then a G chord (G, B, D).",
    hint: "F is the white key just left of the group of THREE black keys. Same hand shape, just moved.",
    kind: "sequence",
    sequence: [
      [5, 9, 0],
      [7, 11, 2],
    ],
    show: [5, 9, 0],
  },
  {
    id: "flavour",
    title: "A fourth note is where the flavour lives",
    big: "Three notes is a chord. A fourth note is a mood.",
    points: [
      "Keep skipping. After C, E, G the next skip lands on B. C, E, G, B is that dreamy, jazzy, film-score sound.",
      "This is the difference between 'a chord' and 'a nice chord'. Every vibe in the panel below is just this trick applied in different ways.",
      "You don't need to know what it's called to use it. Add the fourth note, listen, keep it if you like it.",
    ],
    task: "Play C, E, G and B together.",
    hint: "It's the C chord you already know, plus the white key just below the next C up.",
    kind: "pcs",
    pcs: [0, 4, 7, 11],
    show: [0, 4, 7, 11],
  },
  {
    id: "time",
    title: "Playing in time beats playing more notes",
    big: "A simple chord landing exactly on the beat sounds good. A clever chord landing late sounds wrong.",
    points: [
      "This is the one thing that separates 'learning piano' from 'making music', and it's the part guitarists usually already have.",
      "Start the drums below. Play one chord every time the loop comes back to the start. Don't add anything else.",
      "Boring and in time is the goal. You can add notes later — you can never add timing later.",
    ],
    task: "Start the drum kit, then play four chords in time with it — one each time the beat comes round.",
    hint: "Hit Play on the drum kit further down the page, then count to four and change chord on every '1'.",
    kind: "onsets",
    onsets: 4,
  },
  {
    id: "riff",
    title: "Riffing is a left hand that stays and a right hand that wanders",
    big: "Hold the chord underneath. Wander over the safe notes on top. That's improvising.",
    points: [
      "The safe notes are the ones that can't clash with the chord. Turn on 'safe keys' in the vibe panel and they light up.",
      "You don't need to plan a melody. Move slowly, land on notes that sound good, and leave gaps.",
      "This is exactly what you already do soloing on guitar. Same instinct, different furniture.",
    ],
    task: "Hold a low note with your left hand and play three different higher notes with your right, one after another.",
    hint: "Left hand stays put the whole time. Only the right hand moves.",
    kind: "riff",
    safe: [0, 2, 4, 7, 9],
  },
];
