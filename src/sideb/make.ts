import { BAR, BEAT, MOST_DOTS, STEP, barOf, chordOn, clamp, layer, noteName, notesIn, part, scaleOf, uid, lineAt, type Dot, type Key, type Layer, type Mark, type Note, type Part, type Piece } from "./model";
import { newTune, settle, type Ground } from "./tools";
import { toneOf } from "./sound/tones";
import { k, w } from "@/content/say";

/*
  HELP WITH THE HARD PARTS
  Chords that belong together, a bass that follows them, a fill where a drummer
  would play one, a whole piece to start from, and a loop laid out as a song.
  All of it gives back plain notes and blocks, so everything stays open to change.
*/
const pick = <T,>(x: readonly T[]) => x[Math.floor(Math.random() * x.length)];
const pc = (m: number) => ((m % 12) + 12) % 12;

/* ---------- chords ---------- */
/** Four steps of the key. What sounds bright in major is not what sounds bright in minor, so each has its own. */
export const TURNS: readonly { id: string; name: string; major: readonly number[]; minor: readonly number[] }[] = [
  { id: "up", name: k("Uplifting"), major: [1, 5, 6, 4], minor: [1, 6, 3, 7] },
  { id: "bitter", name: k("Bittersweet"), major: [6, 4, 1, 5], minor: [1, 4, 6, 7] },
  { id: "dream", name: k("Dreamy"), major: [1, 3, 4, 4], minor: [1, 3, 6, 4] },
  { id: "tense", name: k("Restless"), major: [2, 4, 6, 5], minor: [1, 7, 6, 5] },
  { id: "jazz", name: k("Jazzy"), major: [2, 5, 1, 6], minor: [4, 7, 3, 6] },
  { id: "home", name: k("Coming home"), major: [4, 5, 3, 6], minor: [6, 7, 1, 1] },
  { id: "two", name: k("Two chords"), major: [1, 4, 1, 4], minor: [1, 4, 1, 4] },
];
export const turnOf = (id: string, key: Key) => { const t = TURNS.find((x) => x.id === id) ?? TURNS[0]; return key.minor ? t.minor : t.major; };
/** How chords are played. */
export const HITS = [["held", k("Held")], ["beat", k("On every beat")], ["off", k("Between the beats")], ["push", k("Pushed")], ["rise", k("One note at a time")], ["strum", k("Strummed")]] as const;
export type Hit = (typeof HITS)[number][0];

const seven = (key: Key) => { const s = scaleOf(key).steps; return s.length === 7 ? s : scaleOf({ root: key.root, minor: key.minor }).steps; };
/** The chord on one step of the key, lowest note first. */
export function chordAt(key: Key, step: number, size = 3) { const s = seven(key), on: Key = scaleOf(key).steps.length === 7 ? key : { root: key.root, minor: key.minor }; return chordOn(48 + key.root + s[(step - 1) % 7], on, size); }
/** What a musician would call it. */
export function chordName(notes: readonly number[]) {
  const [r, ...up] = notes, on = up.map((n) => pc(n - r)), third = on.includes(3) ? 3 : on.includes(4) ? 4 : 0, fifth = on.includes(7) ? 7 : on.includes(6) ? 6 : on.includes(8) ? 8 : 7, top = on.includes(11) ? "maj7" : on.includes(10) ? "7" : "";
  return noteName(r).replace(/-?\d+$/, "") + (third === 3 ? (fifth === 6 ? "dim" : "m") : fifth === 8 ? "aug" : third ? "" : "sus") + top;
}
/** Turns a chord over until it sits near the last one, the way hands move on a keyboard. */
function near(notes: readonly number[], to: number) {
  let best = [...notes], far = Infinity;
  for (let turn = -notes.length * 2; turn <= notes.length * 3; turn++) {
    const n = notes.length, y = notes.map((_, i) => { const j = turn + i, o = Math.floor(j / n); return notes[((j % n) + n) % n] + o * 12; }), d = Math.abs(y.reduce((a, b) => a + b, 0) / n - to);
    if (d < far) { far = d; best = y; }
  }
  return best;
}
export type Chords = { steps: readonly number[]; hit: Hit; full: boolean; /** How long each chord lasts, in ticks. */ long: number };
export function chordsFor(key: Key, { steps, hit, full, long }: Chords, home = 62): Note[] {
  const out: Note[] = []; let mid = home;
  steps.forEach((step, i) => {
    const at = i * long, c = near(chordAt(key, step, full ? 4 : 3), mid); mid = (c.reduce((a, b) => a + b, 0) / c.length + home) / 2;
    const put = (t: number, d: number, v: number, notes = c) => { if (t < long) for (const p of notes) out.push({ t: at + t, d: Math.min(d, long - t), p: clamp(p, 21, 108), v }); };
    if (hit === "held") put(0, long, 78);
    else if (hit === "beat") for (let t = 0; t < long; t += BEAT) put(t, BEAT - STEP, t % (BEAT * 2) ? 70 : 84);
    else if (hit === "off") for (let t = BEAT / 2; t < long; t += BEAT) put(t, STEP * 1.5, 80);
    else if (hit === "push") for (let t = 0, j = 0; t < long; t += [3, 3, 2][j++ % 3] * STEP) put(t, STEP * 2, j % 3 ? 74 : 86);
    else if (hit === "rise") { const row = [...c, ...c.slice(1, -1).reverse()]; for (let t = 0, j = 0; t < long; t += STEP * 2, j++) put(t, STEP * 2, j % 4 ? 72 : 86, [row[j % row.length]]); }
    else c.forEach((p, j) => put(j * 5, long, 80 - j * 3, [p]));
  });
  return out;
}

/* ---------- what is sounding ---------- */
/** The notes under one moment, whoever plays them. */
const under = (notes: readonly Note[], t: number) => notes.filter((n) => n.t <= t && n.t + n.d > t);
/** The note a chord is built on, even when it has been turned over. */
export function rootOf(notes: readonly number[]) {
  const all = new Set(notes.map(pc)); let best = notes[0] ?? 0, top = -1;
  for (const n of [...notes].sort((a, b) => a - b)) { const r = pc(n), s = (all.has(pc(r + 7)) ? 3 : 0) + (all.has(pc(r + 3)) || all.has(pc(r + 4)) ? 2 : 0) + (all.has(pc(r + 10)) || all.has(pc(r + 11)) ? 1 : 0); if (s > top) { top = s; best = n; } }
  return pc(best);
}
/** Whether a layer plays chords, or one note at a time. */
export const chordal = (l: Layer) => l.kind === "tone" && l.parts.some((x) => x.notes.length > 2 && new Set(x.notes.map((n) => Math.round(n.t / 12))).size <= x.notes.length / 2);
export const isBass = (l: Layer) => l.kind === "tone" && toneOf(l.sound).group === "Bass";
/** Everything another instrument plays while a block is heard, moved to where the block starts. */
export const around = (p: Piece, l: Layer | null, x: Pick<Part, "at" | "loop">, only?: (o: Layer) => boolean): Note[] => p.layers.filter((o) => o.kind === "tone" && o.id !== l?.id && !o.mute && (!only || only(o))).flatMap((o) => [...notesIn(o, x.at, x.at + x.loop)].map((n) => ({ ...n, t: n.t - x.at })));
/** Which notes fit at one moment, or nothing when nobody plays. */
export const fitting = (notes: readonly Note[]) => (t: number) => { const u = under(notes, t); return u.length > 1 ? new Set(u.map((n) => pc(n.p))) : null; };

/* ---------- a bass that follows ---------- */
export const WALKS = [["long", k("Long notes")], ["beat", k("On every beat")], ["run", k("Running")], ["bounce", k("Bouncing")], ["off", k("Between the beats")], ["kick", k("With the kick drum")]] as const;
export type Walk = (typeof WALKS)[number][0];
/** Plays the root of whatever chord is sounding. With no chord there, it stays on the home note. */
export function bassUnder(chords: readonly Note[], kicks: readonly number[], key: Key, loop: number, bar: number, walk: Walk, low: number): Note[] {
  const at = (t: number) => { for (const s of [t, t + STEP, t + STEP * 2, t - STEP * 2]) { const u = under(chords, s); if (u.length > 1) return rootOf(u.map((n) => n.p)); } return u1(t); }, u1 = (t: number) => { const u = under(chords, t); return u.length ? pc(u[0].p) : pc(key.root); };
  const from = low + 4, seat = (r: number) => { let p = from + pc(r - from); if (p > low + 14) p -= 12; return p; }, out: Note[] = [], put = (t: number, d: number, up: number, v: number) => { if (t < loop) out.push({ t, d: Math.min(d, loop - t), p: seat(at(t)) + up, v }); };
  if (walk === "long") { for (let b = 0; b < loop; b += bar) { let t = b; for (let s = b + BEAT; s <= b + bar; s += BEAT) if (s === b + bar || at(s) !== at(t)) { put(t, s - t - 2, 0, 100); t = s; } } }
  else if (walk === "beat") for (let t = 0; t < loop; t += BEAT) put(t, BEAT - STEP / 2, 0, t % bar ? 88 : 106);
  else if (walk === "run") for (let t = 0; t < loop; t += STEP * 2) put(t, STEP * 2 - 4, 0, t % BEAT ? 78 : 100);
  else if (walk === "bounce") for (let t = 0; t < loop; t += STEP * 2) put(t, STEP * 1.5, t % BEAT ? 12 : 0, t % BEAT ? 80 : 102);
  else if (walk === "off") for (let t = STEP * 2; t < loop; t += BEAT) put(t, STEP * 1.75, 0, 98);
  else { const hits = kicks.length ? [...new Set(kicks.map((t) => Math.round(t / STEP) * STEP).filter((t) => t < loop))].sort((a, b) => a - b) : Array.from({ length: Math.ceil(loop / bar) }, (_, i) => [i * bar, i * bar + STEP * 6, i * bar + STEP * 10]).flat().filter((t) => t < loop); hits.forEach((t, i) => put(t, Math.min(BEAT, (hits[i + 1] ?? loop) - t) - 4, 0, 102)); }
  return out;
}
export const kicksIn = (p: Piece, x: Pick<Part, "at" | "loop">) => p.layers.filter((l) => l.kind === "drums" && !l.mute).flatMap((l) => [...notesIn(l, x.at, x.at + x.loop)].filter((n) => n.p === 0).map((n) => n.t - x.at));

/* ---------- drums by style ---------- */
/** Which pad each letter row plays. */
const ROWS = { kick: 0, snare: 1, clap: 2, rim: 3, hat: 4, open: 5, low: 6, high: 7, perc: 8, crash: 9 } as const;
type Rows = Partial<Record<keyof typeof ROWS, string>>;
export type Style = { id: string; name: string; bpm: readonly [number, number]; swing?: number; minor: boolean; kit: string; beat: Rows; chords: readonly string[]; hit: Hit; full?: boolean; bass: string; walk: Walk; tune: readonly string[]; turns: readonly string[] };
/** The rhythm each kind of music is known by, with sounds that suit it. */
export const STYLES: readonly Style[] = [
  { id: "lofi", name: "Lo-fi", bpm: [74, 86], swing: 0.58, minor: true, kit: "dusty", beat: { kick: "X......xX.x.....", snare: "....X.......X...", hat: "x.x.x.x.x.x.x.x.", rim: "..............o." }, chords: ["electric", "nylon"], hit: "held", full: true, bass: "finger", walk: "kick", tune: ["vibes", "flute", "kalimba"], turns: ["dream", "jazz", "bitter"] },
  { id: "boombap", name: "Boom bap", bpm: [86, 94], swing: 0.57, minor: true, kit: "dusty", beat: { kick: "X.x....x..X.....", snare: "....X.......X..o", hat: "x.x.x.xxx.x.x.x." }, chords: ["electric", "piano"], hit: "push", full: true, bass: "upright", walk: "kick", tune: ["trumpet", "vibes"], turns: ["tense", "jazz"] },
  { id: "trap", name: "Trap", bpm: [134, 146], minor: true, kit: "r808", beat: { kick: "X.....x...X..x..", clap: "........X.......", hat: "x.x.x.xxx.x.xxxx", open: "......x........." }, chords: ["bells", "pad"], hit: "rise", bass: "bass808", walk: "kick", tune: ["pluck", "flute"], turns: ["tense", "home"] },
  { id: "house", name: "House", bpm: [120, 126], swing: 0.53, minor: true, kit: "house", beat: { kick: "X...X...X...X...", clap: "....X.......X...", open: "..x...x...x...x.", hat: "x.oxx.oxx.oxx.ox" }, chords: ["organ", "piano"], hit: "push", full: true, bass: "acid", walk: "off", tune: ["lead", "pluck"], turns: ["up", "bitter"] },
  { id: "techno", name: "Techno", bpm: [128, 136], minor: true, kit: "techno", beat: { kick: "X...X...X...X...", hat: "..x...x...x...x.", clap: "............x...", perc: "...o..o....o..o." }, chords: ["pad", "supersaw"], hit: "off", bass: "reese", walk: "run", tune: ["pluck", "lead"], turns: ["two", "tense"] },
  { id: "dnb", name: k("Drum and bass"), bpm: [170, 176], minor: true, kit: "studio", beat: { kick: "X.........X.....", snare: "....X..o.o..X...", hat: "x.x.x.x.x.x.x.x." }, chords: ["pad", "electric"], hit: "held", full: true, bass: "reese", walk: "long", tune: ["pluck", "vibes"], turns: ["dream", "up"] },
  { id: "reggaeton", name: "Reggaeton", bpm: [90, 98], minor: true, kit: "r808", beat: { kick: "X...X...X...X...", snare: "...X..X....X..X.", hat: "x.x.x.x.x.x.x.x." }, chords: ["pluck", "nylon"], hit: "off", bass: "sub", walk: "kick", tune: ["marimba", "flute"], turns: ["up", "bitter"] },
  { id: "afro", name: "Afrobeats", bpm: [102, 110], swing: 0.53, minor: false, kit: "hands", beat: { kick: "X..x..X.....x...", rim: "X..x..x...x.x...", hat: "x.xxx.xxx.xxx.xx", clap: "....x.......x..." }, chords: ["electric", "pluck"], hit: "push", bass: "finger", walk: "bounce", tune: ["kalimba", "marimba"], turns: ["up", "home"] },
  { id: "rock", name: k("Rock"), bpm: [112, 128], minor: false, kit: "rock", beat: { kick: "X.......X.x.....", snare: "....X.......X...", hat: "X.x.X.x.X.x.X.x." }, chords: ["steel", "organ"], hit: "strum", bass: "finger", walk: "run", tune: ["lead", "brass"], turns: ["up", "bitter"] },
  { id: "disco", name: k("Disco"), bpm: [112, 120], minor: true, kit: "studio", beat: { kick: "X...X...X...X...", snare: "....X.......X...", open: "..x...x...x...x.", hat: "x...x...x...x..." }, chords: ["clav", "strings"], hit: "off", bass: "finger", walk: "bounce", tune: ["strings", "brass"], turns: ["up", "jazz"] },
  { id: "bhangra", name: "Bhangra", bpm: [96, 106], swing: 0.55, minor: true, kit: "dhol", beat: { kick: "X.....X.X.....x.", snare: "..xxx.x...xxx.x.", clap: "....X.......X...", open: "x.x.x.x.x.x.x.x." }, chords: ["harmonium", "santoor"], hit: "off", bass: "sub", walk: "beat", tune: ["shehnai", "santoor"], turns: ["two", "home"] },
  { id: "filmi", name: "Filmi", bpm: [84, 100], minor: true, kit: "tabla", beat: { snare: "X...............", kick: "..x.........x...", perc: "....X...x.....x.", hat: "......x...x.....", open: "............x..." }, chords: ["strings", "santoor"], hit: "held", bass: "upright", walk: "long", tune: ["flute", "violin", "sitar"], turns: ["home", "bitter"] },
];
export function styleBeat(s: Style): Note[] { return (Object.entries(s.beat) as [keyof typeof ROWS, string][]).flatMap(([row, line]) => [...line].flatMap((c, i) => (c === "." ? [] : [{ t: i * STEP, d: STEP, p: ROWS[row], v: c === "X" ? 118 : c === "x" ? 88 : 56 }]))); }

/** The last beats of a pattern, played the way a drummer turns a corner. */
export function withFill(notes: readonly Note[], loop: number, bar: number): Note[] {
  const long = Math.min(bar, BEAT * pick([1, 2, 2])), from = loop - long, kept = notes.filter((n) => n.t < from || n.p === 0 && n.t < from + STEP), n = Math.round(long / STEP), row = pick([[1, 1, 1, 1], [7, 7, 6, 6], [1, 7, 6, 6], [1, 1, 7, 6]]), gap = n > 4 ? pick([3, 6, -1]) : -1;
  for (let i = 0; i < n; i++) if (i !== gap) kept.push({ t: from + i * STEP, d: STEP, p: row[Math.floor((i / n) * row.length)], v: Math.round(74 + (i / n) * 44) });
  return kept;
}
/** Quiet hits on the snare between the loud ones, which is what makes a beat roll. */
export function withGhosts(notes: readonly Note[], loop: number): Note[] {
  const full = new Set(notes.filter((n) => n.p <= 2).map((n) => Math.round(n.t / STEP))), out = [...notes];
  for (let i = 0; i < Math.round(loop / STEP); i++) if (i % 2 && !full.has(i) && [3, 7, 9, 15].includes(i % 16) && Math.random() < 0.75) out.push({ t: i * STEP, d: STEP, p: 1, v: Math.round(34 + Math.random() * 14) });
  return out;
}

/* ---------- a piece out of nothing ---------- */
/** Four layers that belong together, never the same twice. They come in one after the other, so it already moves like music. */
export function compose(s: Style): Piece {
  const [a, b] = s.bpm, key: Key = { root: pick([0, 2, 3, 5, 7, 9, 10]), minor: s.minor }, steps = turnOf(pick(s.turns), key), voice = pick(s.chords), lead = pick(s.tune), t = toneOf(lead), home = clamp(toneOf(voice).home + 2, 54, 70);
  const chords = chordsFor(key, { steps, hit: s.hit, full: !!s.full, long: BAR }, home), beat = styleBeat(s), kicks = [0, 1, 2, 3].flatMap((i) => beat.filter((n) => n.p === 0).map((n) => n.t + i * BAR)), bass = toneOf(s.bass), held = chordsFor(key, { steps, hit: "held", full: false, long: BAR }, home);
  const g: Ground = { loop: BAR * 4, snap: STEP * 2, key, bar: BAR }, low = Math.max(t.low, t.home - 7), tune = newTune(g, low, Math.min(t.high, low + 22), fitting(held)), light = beat.filter((n) => n.p > 2), roll = Array.from({ length: 4 }, (_, i) => beat.map((n) => ({ ...n, t: n.t + i * BAR }))).flat();
  return {
    name: w("{style} idea", { style: w(s.name) }), bpm: Math.round(a + Math.random() * (b - a)), swing: s.swing ?? 0.5, ...key,
    layers: [
      layer("drums", s.kit, 0, [part(0, 4, 1, light.length ? light : beat), part(4, 12, 4, withFill(roll, BAR * 4, BAR))], { room: 0.08 }),
      layer("tone", s.bass, 1, [part(4, 12, 4, bassUnder(held, kicks, key, BAR * 4, BAR, s.walk, bass.low))], { room: 0 }),
      layer("tone", voice, 2, [part(0, 16, 4, chords)], { vol: 0.6, room: 0.28 }),
      layer("tone", lead, 3, [part(8, 8, 4, settle(tune))], { vol: 0.6, room: 0.32, echo: 0.22 }),
    ],
  };
}

/* ---------- a loop becomes a song ---------- */
const INTRO = k("Intro"), VERSE = k("Verse"), CHORUS = k("Chorus"), BRIDGE = k("Bridge"), OUTRO = k("Outro");
export const PLANS: readonly { id: string; name: string; about: string; shape: readonly (readonly [string, number])[] }[] = [
  { id: "short", name: k("Short"), about: k("For a video or a story"), shape: [[INTRO, 4], [VERSE, 8], [CHORUS, 8], [OUTRO, 4]] },
  { id: "song", name: k("A song"), about: k("Two verses, two choruses"), shape: [[INTRO, 4], [VERSE, 8], [CHORUS, 8], [VERSE, 8], [CHORUS, 8], [OUTRO, 4]] },
  { id: "long", name: k("A long song"), about: k("With a bridge before the last chorus"), shape: [[INTRO, 8], [VERSE, 16], [CHORUS, 8], [VERSE, 16], [CHORUS, 8], [BRIDGE, 8], [CHORUS, 16], [OUTRO, 8]] },
];
export const planBars = (id: string) => PLANS.find((x) => x.id === id)!.shape.reduce((a, [, n]) => a + n, 0);
type Role = "beat" | "bass" | "chords" | "tune";
/** Lays what is there along a whole song: who plays where, and a fill before every change. Blocks that repeat are linked, so one change reaches them all. */
export function layOut(p: Piece, id: string): Piece {
  const { shape } = PLANS.find((x) => x.id === id) ?? PLANS[1], B = barOf(p); let link = Math.max(0, ...p.layers.flatMap((l) => l.parts.map((x) => x.link ?? 0)));
  const role = (l: Layer): Role => (l.kind === "drums" ? "beat" : isBass(l) ? "bass" : chordal(l) ? "chords" : "tune"), live = p.layers.filter((l) => l.kind !== "song" && l.parts.some((x) => x.notes.length)); if (!live.length) return p;
  const of = (r: Role) => live.filter((l) => role(l) === r), beat = of("beat"), bass = of("bass"), chords = of("chords"), tune = of("tune"), some = (...x: Layer[][]) => new Set(x.flat()), first = (x: Layer[]) => x.slice(0, Math.ceil(x.length / 2));
  const calm = chords.length ? chords : tune.length ? tune : bass.length ? bass : beat, plays: Record<string, Set<Layer>> = { [INTRO]: some(first(calm)), [VERSE]: some(first(beat), bass, chords, chords.length ? [] : first(tune), live.length < 3 ? live : []), [CHORUS]: new Set(live), [BRIDGE]: some(calm, tune), [OUTRO]: some(first(calm), first(bass)) };
  // A layer with two patterns keeps the lighter one for the quiet parts.
  const best = new Map(live.map((l) => { const all = l.parts.filter((x) => x.notes.length).sort((a, b) => a.notes.length / a.loop - b.notes.length / b.loop); return [l, { light: all[0], full: all[all.length - 1] }] as const; })), links = new Map<Part, number>(), made = new Map<Layer, Part[]>(live.map((l) => [l, []])), marks: Mark[] = [];
  let at = 0;
  shape.forEach(([name, bars], i) => {
    marks.push({ t: at * B, name: w(name) });
    for (const l of live) {
      const b = best.get(l)!, quiet = name === INTRO || name === OUTRO || name === BRIDGE, enter = name === INTRO && l.kind === "drums" && b.light !== b.full;
      if (!plays[name].has(l) && !enter) continue;
      const x = quiet ? b.light : b.full, turn = l.kind === "drums" && i < shape.length - 1 && !quiet, long = bars - (turn ? 1 : 0), one: Part = { ...x, id: uid(), at: at * B, len: long * B, mute: undefined }; if (!links.has(x)) links.set(x, ++link); one.link = links.get(x);
      made.get(l)!.push(one);
      if (turn) { const from = (long * B) % x.loop, own = x.notes.filter((n) => n.t >= from && n.t < from + B).map((n) => ({ ...n, t: n.t - from })); made.get(l)!.push({ ...x, id: uid(), at: (at + long) * B, len: B, loop: B, link: undefined, mute: undefined, notes: withFill(own.length ? own : x.notes.filter((n) => n.t < B), B, B) }); }
    }
    at += bars;
  });
  // A number only one block has says nothing.
  const count = new Map<number, number>(); for (const x of [...made.values()].flat()) if (x.link) count.set(x.link, (count.get(x.link) ?? 0) + 1);
  return { ...p, marks, layers: p.layers.map((l) => { const parts = made.get(l); return parts?.length ? { ...l, parts: parts.map((x) => (x.link && (count.get(x.link) ?? 0) < 2 ? { ...x, link: undefined } : x)) } : l; }) };
}

/* ---------- a movement becomes a line ---------- */
/** The few dots that say the same as many. */
function thin(d: readonly Dot[], most: number): Dot[] {
  if (d.length <= 2) return [...d];
  let keep = [0, d.length - 1];
  while (keep.length < most) { let far = 0.02, at = -1; for (let j = 1; j < keep.length; j++) { const pair = [d[keep[j - 1]], d[keep[j]]]; for (let i = keep[j - 1] + 1; i < keep[j]; i++) { const e = Math.abs(lineAt(pair, d[i].t) - d[i].v); if (e > far) { far = e; at = i; } } } if (at < 0) break; keep = [...keep, at].sort((a, b) => a - b); }
  return keep.map((i) => d[i]);
}
/**
  What a hand did to a control while a block was playing, laid into the line of that control. It comes back
  with every repeat of the block, as the notes do. Outside it, the line stays as it was. Nothing when it can't hold more.
*/
export function weave(was: readonly Dot[], rest: number, moved: readonly Dot[], x: Pick<Part, "at" | "len" | "loop">): Dot[] | null {
  const runs: Dot[][] = [], hold = (t: number) => (was.length ? lineAt(was, t) : rest);
  for (const d of moved) { const t = Math.round(d.t - x.at); if (t < 0 || t >= x.len) continue; const y = { t: t % x.loop, v: Math.round(clamp(d.v, 0, 1) * 1000) / 1000 }, run = runs[runs.length - 1], last = run?.[run.length - 1]; if (!last || y.t < last.t) runs.push([y]); else if (y.t > last.t) run.push(y); else last.v = y.v; }
  for (const most of [7, 5, 3, 2]) {
    let out = [...was];
    for (const run of runs) { const few = thin(run, most), a = few[0].t, b = few[few.length - 1].t; for (let k = x.at; k < x.at + x.len; k += x.loop) { const from = k + a - 1, to = Math.min(x.at + x.len, k + b + 1), edge = [{ t: from, v: hold(from) }, { t: to, v: hold(to) }]; out = out.filter((d) => d.t < from || d.t > to).concat(edge.filter((d) => d.t >= 0), few.map((d) => ({ t: k + d.t, v: d.v })).filter((d) => d.t < to)); } }
    out.sort((p, q) => p.t - q.t); out = out.filter((d, i) => !i || d.t > out[i - 1].t); if (out.length && out[0].t > 0 && !was.length) out.unshift({ t: 0, v: rest });
    if (out.length <= MOST_DOTS) return out;
  }
  return null;
}
