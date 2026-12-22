/** Side B's own settings. Prices come from the shop config, never from here. */
export const SIDE_B = {
  startGroove: 0,
  defaultVolume: 0.7,
  /** Countries on the radio dial, in order. India is always last. */
  markets: ["US", "CA", "GB", "DE", "FR", "AU", "SG", "IN"],
};

export const STATIONS = [
  { id: "vinyl", name: "Vinyl", verb: "spin", help: ["Grab the record and push it.", "Let go. It catches up."] },
  { id: "song", name: "Song", verb: "mix", help: ["Bring any song you have.", "Slow it, loop it, play over it."] },
  { id: "drums", name: "Drums", verb: "tap", help: ["Tap squares to write a beat.", "Hit the pads to play over it."] },
  { id: "lines", name: "Lines", verb: "pluck", help: ["The grid is strung. Strum it.", "Fast is loud. Slow is soft."] },
  { id: "waves", name: "Waves", verb: "draw", help: ["Hold and draw a melody.", "Up is higher. Right is brighter."] },
  { id: "crates", name: "Crates", verb: "dig", help: ["Flip through. Pull one out.", "It changes everything."] },
  { id: "tempo", name: "Tempo", verb: "hold", help: ["Tap along. The music will stop.", "Keep tapping until it returns."] },
  { id: "india", name: "India", verb: "tune", help: ["Turn the dial. Find the signal.", "Same music. Clearer station."] },
  { id: "tape", name: "Tape", verb: "keep", help: ["Record what you play.", "Then take the file with you."] },
] as const;
export type StationId = (typeof STATIONS)[number]["id"];

export const VOICES = ["kick", "snare", "hat", "open", "perc", "clap"] as const;
export type Voice = (typeof VOICES)[number];
export const LAYERS = ["record", "drums", "lines", "waves"] as const;
export type Layer = (typeof LAYERS)[number];

export type Groove = {
  name: string; bpm: number; key: string; swing: number; root: number; pent: number[];
  timbre: "keys" | "stab" | "pluck" | "skank" | "pad" | "drone" | "nylon";
  percHz: number; light: [string, string]; chords: number[][]; bass: string;
} & Record<Voice, string>;

/* Supplied with the brief, already matched to their keys. Do not change notes. */
export const GROOVES: Groove[] = [
  { name: "Midnight Chai", bpm: 78, key: "A minor", swing: 0.58, root: 45, pent: [0, 3, 5, 7, 10],
    timbre: "keys", percHz: 820, light: ["#EAFA42", "#BEB9CC"],
    chords: [[50, 57, 60, 64, 65], [43, 53, 57, 59, 62], [48, 55, 59, 62, 64], [45, 52, 55, 59, 60]],
    bass: "r.....r...5.....",
    kick: "X.....x...x.....", snare: "....X.......X...", hat: "x.x.x.x.x.x.x.xx",
    open: "................", perc: ".......x..x.....", clap: "................" },
  { name: "Basement Four", bpm: 122, key: "F minor", swing: 0.54, root: 41, pent: [0, 3, 5, 7, 10],
    timbre: "stab", percHz: 560, light: ["#EAFA42", "#F79B34"],
    chords: [[53, 60, 63, 67, 68], [49, 56, 60, 63, 65], [46, 56, 60, 61, 65], [48, 55, 58, 60, 63]],
    bass: "..r..r..r..r..o.",
    kick: "X...X...X...X...", snare: "................", hat: "x.xxx.xxx.xxx.xx",
    open: "..x...x...x...x.", perc: "...x..x....x..x.", clap: "....X.......X..." },
  { name: "Salt Road", bpm: 108, key: "G minor", swing: 0.52, root: 43, pent: [0, 3, 5, 7, 10],
    timbre: "pluck", percHz: 340, light: ["#FCA272", "#FAE65D"],
    chords: [[55, 58, 62, 65], [48, 58, 62, 64, 67], [55, 58, 62, 65], [53, 57, 60, 64]],
    bass: "r..r..r...5.o...",
    kick: "X..x..x.X..x..x.", snare: "...x..x....x.x..", hat: "x.xxx.xxx.xxx.xx",
    open: "..x.......x.....", perc: "x..x..x.x..x.x..", clap: "................" },
  { name: "Rain on Tin", bpm: 72, key: "A minor", swing: 0.56, root: 45, pent: [0, 3, 5, 7, 10],
    timbre: "skank", percHz: 640, light: ["#BEB9CC", "#2565A2"],
    chords: [[57, 60, 64, 67], [50, 57, 60, 65], [57, 60, 64, 67], [52, 59, 62, 67]],
    bass: "r..r.5....o.5...",
    kick: "........X.......", snare: "........X.......", hat: "x.x.x.x.x.x.x.x.",
    open: "................", perc: "......x.......x.", clap: "................" },
  { name: "Neon Ferry", bpm: 100, key: "E minor", swing: 0.5, root: 40, pent: [0, 3, 5, 7, 10],
    timbre: "pad", percHz: 980, light: ["#F79B34", "#BEB9CC"],
    chords: [[52, 59, 62, 66, 67], [48, 55, 59, 64], [43, 55, 59, 62], [50, 57, 62, 66]],
    bass: "r.o.r.o.r.o.r.o.",
    kick: "X...X...X...X...", snare: "....X.......X...", hat: "x.x.x.x.x.x.x.x.",
    open: "..............x.", perc: "..........x..x..", clap: "............X..." },
  { name: "Two Step Home", bpm: 132, key: "C minor", swing: 0.6, root: 48, pent: [0, 3, 5, 7, 10],
    timbre: "stab", percHz: 1100, light: ["#EAFA42", "#2565A2"],
    chords: [[48, 58, 62, 63, 67], [56, 60, 63, 67], [53, 60, 63, 67, 68], [55, 58, 62, 65]],
    bass: "r..r......r..o..",
    kick: "X.........x.....", snare: "....X.......X...", hat: "..x...x...x..xx.",
    open: "......x.......x.", perc: "...x..x....x...x", clap: ".......x........" },
  { name: "Monsoon Local", bpm: 90, key: "D major", swing: 0.5, root: 50, pent: [0, 2, 4, 7, 9],
    timbre: "drone", percHz: 294, light: ["#FAE65D", "#A7AD39"],
    chords: [[50, 57, 62, 64, 66], [50, 57, 62, 64, 66], [43, 55, 59, 62, 64], [50, 57, 62, 64, 66]],
    bass: "r...........5...",
    kick: "X.x.........X...", snare: "................", hat: "......x...x.....",
    open: "................", perc: "x...x...x.....x.", clap: "................" },
  { name: "Window Seat", bpm: 68, key: "C major", swing: 0.5, root: 48, pent: [0, 2, 4, 7, 9],
    timbre: "nylon", percHz: 900, light: ["#FCFCFC", "#FCA272"],
    chords: [[48, 55, 59, 62, 64], [45, 55, 59, 60, 64], [50, 57, 60, 64, 65], [43, 53, 57, 59, 64]],
    bass: "r..55..rr..55..r",
    kick: "x..xx..xx..xx..x", snare: "................", hat: "xxxxxxxxxxxxxxxx",
    open: "................", perc: "x..x..x...x..x..", clap: "................" },
];
export const MONSOON = 6;

/** 6 voices x 16 steps: 0 rest, 1 normal, 2 accent. */
export const gridOf = (g: Groove) =>
  Uint8Array.from(VOICES.flatMap((v) => [...g[v]].map((c) => (c === "X" ? 2 : c === "x" ? 1 : 0))));

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
/** Note i of the pentatonic scale. Every playable note comes from here or from a chord. */
export const scaleNote = (g: Groove, i: number) => g.root + 12 * Math.floor(i / 5) + g.pent[((i % 5) + 5) % 5];
/** Note i of a chord, spread over the same range as the strings. */
export function chordNote(g: Groove, bar: number, i: number) {
  const pcs = [...new Set(g.chords[bar % 4].map((n) => n % 12))];
  const notes: number[] = [];
  for (let n = g.root; notes.length <= i; n++) if (pcs.includes(n % 12)) notes.push(n);
  return notes[i];
}
/** Where each kind of chord lands in a bar. The rest are held for the whole bar. */
export const STRIKES: Partial<Record<Groove["timbre"], number[]>> = { keys: [0, 7], stab: [0, 3, 6, 10, 13], skank: [2, 6, 10, 14], nylon: [0, 3, 6, 10, 13] };
/** The bass of one bar. It sits in MIDI 28 to 39 whatever the chord. */
export function bassLine(g: Groove, bar: number) {
  let root = Math.min(...g.chords[bar % 4]);
  while (root > 39) root -= 12;
  while (root < 28) root += 12;
  return [...g.bass].flatMap((c, step) => {
    if (c === ".") return [];
    let gap = 1;
    while (gap < 8 && g.bass[(step + gap) % 16] === ".") gap++;
    return [{ step, gap, midi: root + (c === "5" ? 7 : c === "o" ? 12 : 0) }];
  });
}
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const noteName = (m: number) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
/** The same instruments, moved into the key of a song. */
export function tuned(g: Groove, key: { root: number; minor: boolean }): Groove {
  let root = 40; while (root % 12 !== key.root) root++;
  return { ...g, root, key: `${NAMES[key.root]} ${key.minor ? "minor" : "major"}`, pent: key.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9] };
}
/** The key being heard. A record played faster is also higher, sometimes by less than a whole note. */
export function keyAt(g: Pick<Groove, "key">, rate: number) {
  const [note, ...mode] = g.key.split(" "), up = 12 * Math.log2(rate), shift = Math.round(up), cents = Math.round((up - shift) * 100);
  return { shift, name: `${NAMES[(((NAMES.indexOf(note) + shift) % 12) + 12) % 12]} ${mode.join(" ")}`, cents };
}
