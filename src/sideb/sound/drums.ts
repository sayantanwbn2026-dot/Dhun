import { drive, fall, filter, finish, make, mix, noise, ring, seeded, slide, type Rand } from "./dsp";
import { k } from "@/content/say";

/*
  THE KITS
  Ten pads each, in the same order everywhere, so a beat keeps its sense when
  the kit changes: low, backbeat, clap, tick, closed, open, two toms, colour, crash.
*/
type Pad = readonly [name: string, make: (sr: number, r: Rand) => Float32Array];
export type Kit = { id: string; name: string; about: string; pads: readonly Pad[] };

const kick = (o: { from: number; to: number; glide: number; len: number; click: number; warm: number }) => (sr: number, r: Rand) => {
  const x = fall(slide(sr, o.len, o.from, o.to, o.glide), sr, o.len, 0.0008);
  mix(x, fall(filter(noise(sr, 0.02, r), sr, "high", 2200), sr, 0.016), o.click);
  return finish(o.warm > 0 ? drive(x, o.warm) : x, sr, 0.95);
};
const snare = (o: { f: number; body: number; snap: number; len: number; bright: number }) => (sr: number, r: Rand) => {
  const x = make(sr, o.len + 0.05);
  mix(x, fall(slide(sr, 0.2, o.f * 1.7, o.f, 0.012), sr, 0.16), o.body); mix(x, fall(slide(sr, 0.14, o.f * 2.6, o.f * 1.72, 0.01), sr, 0.1), o.body * 0.5);
  mix(x, fall(filter(filter(noise(sr, o.len, r), sr, "high", 1100), sr, "peak", o.bright, 0.8, 7), sr, o.len, 0.0006), o.snap);
  return finish(drive(x, 1.3), sr, 0.85);
};
const clap = (len: number, f = 1500) => (sr: number, r: Rand) => {
  const x = make(sr, len + 0.05);
  [0, 0.0105, 0.021].forEach((at, i) => mix(x, fall(noise(sr, 0.014, r), sr, 0.016), 0.8 + i * 0.1, Math.floor(at * sr)));
  mix(x, fall(noise(sr, len, r), sr, len), 0.75, Math.floor(0.03 * sr));
  return finish(filter(filter(x, sr, "band", f, 0.9), sr, "high", 600), sr, 0.8);
};
/** Six square tones that don't agree with each other: metal. */
const metal = (sr: number, seconds: number, base: number, r: Rand) => {
  const x = make(sr, seconds), f = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523].map((k) => k * base), p = f.map(() => r());
  for (let i = 0; i < x.length; i++) { let v = 0; for (let k = 0; k < 6; k++) { p[k] += f[k] / sr; if (p[k] >= 1) p[k] -= 1; v += p[k] < 0.5 ? 1 : -1; } x[i] = v / 6; }
  return x;
};
const hat = (len: number, o: { base?: number; air?: number; low?: number } = {}) => (sr: number, r: Rand) => {
  const x = metal(sr, len, o.base ?? 410, r); for (let i = 0; i < x.length; i++) x[i] = x[i] * (1 - (o.air ?? 0.45)) + (r() * 2 - 1) * (o.air ?? 0.45);
  return finish(fall(filter(filter(x, sr, "high", o.low ?? 7000), sr, "high", o.low ?? 7000), sr, len, 0.0004), sr, 0.55);
};
const crash = (len: number, low = 3200) => (sr: number, r: Rand) => {
  const x = metal(sr, len, 295, r); for (let i = 0; i < x.length; i++) x[i] = x[i] * 0.45 + (r() * 2 - 1) * 0.55;
  const y = filter(x, sr, "high", low); fall(y, sr, len, 0.001); mix(y, fall(filter(noise(sr, 0.12, r), sr, "band", 5200, 0.6), sr, 0.12), 0.8);
  return finish(y, sr, 0.6);
};
const tom = (f: number, len: number) => (sr: number, r: Rand) => { const x = fall(slide(sr, len, f * 1.55, f, 0.035), sr, len, 0.0008); mix(x, fall(slide(sr, len, f * 2.4, f * 1.6, 0.03), sr, len * 0.4), 0.3); mix(x, fall(filter(noise(sr, 0.03, r), sr, "band", 1800), sr, 0.025), 0.4); return finish(x, sr, 0.85); };
const rim = (f: number) => (sr: number, r: Rand) => { const x = ring(sr, 0.12, [[f, 0.7, 0.07], [f * 2.36, 0.5, 0.045], [f * 0.52, 0.35, 0.06]]); mix(x, fall(filter(noise(sr, 0.01, r), sr, "high", 3000), sr, 0.008), 0.5); return finish(x, sr, 0.7); };
const wood = (f: number, len = 0.16) => (sr: number) => finish(ring(sr, len, [[f, 1, len], [f * 2.01, 0.42, len * 0.6], [f * 3.02, 0.2, len * 0.4]]), sr, 0.65);
const shaker = (len: number) => (sr: number, r: Rand) => { const x = filter(noise(sr, len, r), sr, "band", 6400, 0.8); for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] *= t < 0.35 ? (t / 0.35) ** 1.5 : ((1 - t) / 0.65) ** 1.6; } return finish(x, sr, 0.5); };
/** Runs a sound through an old sampler: fewer steps, less air. */
const old = (f: (sr: number, r: Rand) => Float32Array, top = 7000) => (sr: number, r: Rand) => { const x = f(sr, r), every = Math.round(sr / 22000); let v = 0; for (let i = 0; i < x.length; i++) { if (i % every === 0) v = Math.round(x[i] * 200) / 200; x[i] = v; } return finish(filter(drive(x, 1.6), sr, "low", top), sr, 0.88); };

/** A tuned skin: the black spot on a tabla pulls its partials into a real note. */
const skin = (f: number, parts: [number, number, number][], tap: number) => (sr: number, r: Rand) => { const x = ring(sr, Math.max(...parts.map((p) => p[2])) * 1.05, parts.map(([k, l, d]) => [f * k, l, d] as const)); mix(x, fall(filter(noise(sr, 0.02, r), sr, "band", 2600, 0.7), sr, 0.014), tap); return finish(x, sr, 0.8); };
/** The bass drum of the pair: the heel of the hand slides, and the note rises. */
const baya = (f: number, rise: number, len: number) => (sr: number, r: Rand) => { const x = fall(slide(sr, len, f * 1.35, f, 0.02, rise), sr, len, 0.002); mix(x, fall(slide(sr, len, f * 2.7, f * 2, 0.02, rise * 2), sr, len * 0.5), 0.28); mix(x, fall(filter(noise(sr, 0.03, r), sr, "band", 700, 0.8), sr, 0.03), 0.35); return finish(x, sr, 0.95); };
const both = (a: (sr: number, r: Rand) => Float32Array, b: (sr: number, r: Rand) => Float32Array) => (sr: number, r: Rand) => { const x = a(sr, r), y = b(sr, r), z = new Float32Array(Math.max(x.length, y.length)); mix(z, x, 0.75); mix(z, y, 0.7); return finish(z, sr, 0.95); };

const bell = (parts: [number, number, number][], tap = 0) => (sr: number, r: Rand) => { const x = ring(sr, Math.max(...parts.map((p) => p[2])) * 1.05, parts); if (tap) mix(x, fall(filter(noise(sr, 0.01, r), sr, "high", 3000), sr, 0.008), tap); return finish(x, sr, 0.6); };
/** Two square tones a little apart: the cowbell of an old drum machine. */
const cow = (sr: number) => { const x = make(sr, 0.4); let a = 0, b = 0; for (let i = 0; i < x.length; i++) { a = (a + 562 / sr) % 1; b = (b + 845 / sr) % 1; x[i] = (a < 0.5 ? 0.5 : -0.5) + (b < 0.5 ? 0.5 : -0.5); } return finish(fall(filter(x, sr, "band", 1100, 1.2), sr, 0.34, 0.001), sr, 0.6); };
/** The sound of the room comes back a moment later. */
const live = (f: Pad[1], size = 0.28, level = 0.22) => (sr: number, r: Rand) => { const x = f(sr, r), y = make(sr, x.length / sr + size); mix(y, x); for (const [at, l] of [[0.011, 0.6], [0.019, 0.5], [0.031, 0.4]] as const) mix(y, x, level * l, Math.floor(at * sr)); mix(y, fall(filter(noise(sr, size, r), sr, "band", 1400, 0.5), sr, size), level * 0.35, Math.floor(0.008 * sr)); return finish(y, sr, 0.9); };
/** Fingers across a ridged gourd. */
const scrape = (sr: number, r: Rand) => { const x = make(sr, 0.3); for (let i = 0; i < 16; i++) mix(x, fall(filter(noise(sr, 0.012, r), sr, "band", 2600 + i * 70, 1.4), sr, 0.01), 0.4 + (i / 16) * 0.6, Math.floor((0.004 + i * 0.0145) * sr)); return finish(x, sr, 0.5); };
const NA = skin(330, [[1, 0.35, 0.5], [2, 1, 0.75], [3, 0.7, 0.6], [4, 0.32, 0.4], [5, 0.2, 0.25]], 0.7), GE = baya(82, 46, 0.62);
const STUDIO = [k("Kick"), k("Snare"), k("Clap"), k("Rim"), k("Closed hat"), k("Open hat"), k("Low tom"), k("High tom"), k("Block"), k("Crash")] as const;
const kit = (id: string, name: string, about: string, names: readonly string[], makes: Pad[1][]): Kit => ({ id, name, about, pads: names.map((n, i) => [n, makes[i]] as const) });

export const KITS: readonly Kit[] = [
  kit("studio", k("Studio kit"), k("A dry, natural drum set"), STUDIO, [kick({ from: 160, to: 52, glide: 0.022, len: 0.38, click: 0.5, warm: 1.2 }), snare({ f: 185, body: 0.55, snap: 0.8, len: 0.24, bright: 3600 }), clap(0.2), rim(820), hat(0.07), hat(0.42), tom(88, 0.5), tom(150, 0.38), wood(860), crash(1.9)]),
  kit("deep", k("Deep kit"), k("Long, low kicks for hip hop and trap"), STUDIO, [kick({ from: 190, to: 43, glide: 0.018, len: 1.15, click: 0.25, warm: 2 }), snare({ f: 205, body: 0.4, snap: 0.9, len: 0.2, bright: 5200 }), clap(0.26, 1250), rim(1680), hat(0.045, { base: 540, low: 8200 }), hat(0.3, { base: 540, low: 8000 }), tom(66, 0.7), tom(112, 0.5), wood(560, 0.3), crash(1.6, 4200)]),
  kit("house", k("House kit"), k("Punchy, for the dance floor"), STUDIO, [kick({ from: 230, to: 50, glide: 0.028, len: 0.3, click: 0.7, warm: 2.4 }), snare({ f: 225, body: 0.5, snap: 0.75, len: 0.16, bright: 4400 }), clap(0.24, 1700), rim(1150), hat(0.05, { air: 0.7 }), hat(0.32, { air: 0.65, low: 6200 }), tom(98, 0.3), tom(165, 0.24), wood(560, 0.12), crash(1.4)]),
  kit("dusty", k("Dusty kit"), k("Soft and worn, like an old record"), STUDIO, [old(kick({ from: 135, to: 56, glide: 0.03, len: 0.32, click: 0.3, warm: 1.4 }), 4200), old(snare({ f: 172, body: 0.6, snap: 0.7, len: 0.2, bright: 2700 }), 5600), old(clap(0.16, 1300), 5200), old(rim(740), 5600), old(hat(0.06, { low: 5200 }), 8000), old(hat(0.3, { low: 4800 }), 7600), old(tom(82, 0.42), 4200), old(tom(138, 0.32), 4600), shaker(0.11), old(crash(1.3, 2400), 6200)]),
  kit("tabla", k("Tabla"), k("The two hand drums of India"), ["Ge", k("Dha"), k("Clap"), k("Tin"), "Te", k("Tun"), k("Dhol, low"), k("Dhol, high"), "Na", k("Bells")],
    [GE, both(GE, NA), clap(0.14, 1900), skin(330, [[1, 1, 0.55], [2, 0.3, 0.3], [3, 0.12, 0.2]], 0.25), skin(520, [[1, 0.5, 0.05], [2.2, 0.5, 0.04], [3.7, 0.4, 0.03]], 1), skin(247, [[1, 1, 0.9], [2, 0.16, 0.4]], 0.15), baya(66, 0, 0.42), skin(236, [[1, 0.9, 0.16], [1.6, 0.6, 0.11], [2.3, 0.45, 0.08]], 0.9), NA, (sr) => finish(ring(sr, 1.3, [[2310, 1, 1.2], [2342, 0.8, 1.1], [5170, 0.5, 0.7], [7890, 0.25, 0.4]]), sr, 0.4)]),
  kit("r808", k("808 kit"), k("The drum machine behind hip hop"), [k("Kick"), k("Snare"), k("Clap"), k("Clave"), k("Closed hat"), k("Open hat"), k("Low conga"), k("High conga"), k("Cowbell"), k("Crash")], [kick({ from: 112, to: 49, glide: 0.03, len: 0.9, click: 0.12, warm: 0.6 }), snare({ f: 180, body: 0.75, snap: 0.55, len: 0.17, bright: 5600 }), clap(0.32, 1080), wood(2480, 0.045), hat(0.04, { base: 520, air: 0.12, low: 7600 }), hat(0.5, { base: 520, air: 0.14, low: 7200 }), tom(125, 0.34), tom(205, 0.24), cow, crash(1.8, 5000)]),
  kit("techno", k("Techno kit"), k("Hard and driving, for four on the floor"), [k("Kick"), k("Snare"), k("Clap"), k("Rim"), k("Closed hat"), k("Open hat"), k("Rumble"), k("Zap"), k("Metal"), k("Ride")], [kick({ from: 300, to: 47, glide: 0.024, len: 0.42, click: 0.9, warm: 4.5 }), snare({ f: 240, body: 0.3, snap: 1, len: 0.13, bright: 6200 }), clap(0.18, 2100), rim(1480), hat(0.035, { air: 0.85, low: 8800 }), hat(0.22, { air: 0.8, low: 7600 }), (sr, r) => { const x = fall(slide(sr, 0.5, 60, 44, 0.08), sr, 0.5, 0.05); mix(x, fall(filter(noise(sr, 0.5, r), sr, "low", 160), sr, 0.4, 0.04), 1.4); return finish(drive(x, 3), sr, 0.8); }, (sr) => finish(fall(slide(sr, 0.16, 3200, 120, 0.022), sr, 0.14), sr, 0.6), bell([[1290, 1, 0.24], [1874, 0.8, 0.2], [3410, 0.6, 0.12], [5230, 0.4, 0.08]], 0.4), hat(0.9, { base: 620, air: 0.3, low: 5600 })]),
  kit("rock", k("Rock kit"), k("Big drums in a live room"), STUDIO, [live(kick({ from: 140, to: 58, glide: 0.018, len: 0.3, click: 1, warm: 1.8 }), 0.2, 0.14), live(snare({ f: 196, body: 0.75, snap: 1, len: 0.28, bright: 3000 }), 0.42, 0.42), live(clap(0.2, 1400)), live(rim(690)), hat(0.085, { base: 380, air: 0.5, low: 5400 }), hat(0.62, { base: 380, air: 0.55, low: 4600 }), live(tom(82, 0.62), 0.4, 0.3), live(tom(134, 0.48), 0.4, 0.3), bell([[2890, 1, 1.4], [4120, 0.7, 1], [5870, 0.5, 0.7], [8130, 0.3, 0.4]], 0.6), crash(2.4, 2600)]),
  kit("dhol", k("Dhol and claps"), k("For bhangra and big street rhythms"), [k("Dhol, low"), k("Dhol, high"), k("Claps"), k("Stick"), k("Shaker"), k("Ankle bells"), k("Nagada"), k("Dholak"), k("Chimta"), k("Manjira")], [live(both(baya(74, 6, 0.46), skin(188, [[1, 0.7, 0.14], [1.6, 0.4, 0.09]], 0.5)), 0.2, 0.18), live(skin(312, [[1, 0.8, 0.13], [1.58, 0.7, 0.1], [2.24, 0.6, 0.08], [3.1, 0.4, 0.05]], 1.3), 0.2, 0.2), live(clap(0.24, 1300), 0.3, 0.4), rim(1180), shaker(0.09), (sr, r) => { const x = make(sr, 0.45); for (let i = 0; i < 9; i++) mix(x, ring(sr, 0.3, [[3600 + r() * 2600, 0.5, 0.2], [6400 + r() * 2200, 0.35, 0.12]]), 0.6, Math.floor(r() * 0.05 * sr)); return finish(x, sr, 0.4); }, live(tom(58, 0.7), 0.4, 0.3), skin(268, [[1, 1, 0.3], [2.02, 0.4, 0.18], [2.9, 0.2, 0.1]], 0.5), bell([[4180, 1, 0.16], [5630, 0.8, 0.12], [7420, 0.6, 0.1]], 1), bell([[3120, 1, 1.5], [3155, 0.8, 1.4], [6890, 0.4, 0.8]])]),
  kit("hands", k("Hand percussion"), k("Congas, bongos and everything that shakes"), [k("Low conga"), k("High conga"), k("Claps"), k("Clave"), k("Shaker"), k("Tambourine"), k("Low bongo"), k("High bongo"), k("Cowbell"), k("Guiro")], [skin(158, [[1, 1, 0.5], [1.55, 0.35, 0.2], [2.3, 0.15, 0.1]], 0.4), skin(236, [[1, 1, 0.36], [1.55, 0.4, 0.15], [2.3, 0.2, 0.08]], 0.5), clap(0.18, 1500), wood(2350, 0.05), shaker(0.12), (sr, r) => { const x = fall(filter(noise(sr, 0.22, r), sr, "high", 6800), sr, 0.12, 0.002); mix(x, ring(sr, 0.3, [[7100, 0.4, 0.26], [8450, 0.35, 0.22], [9700, 0.3, 0.18]]), 0.7); return finish(x, sr, 0.45); }, skin(318, [[1, 1, 0.2], [1.6, 0.35, 0.09]], 0.7), skin(438, [[1, 1, 0.15], [1.6, 0.35, 0.07]], 0.8), bell([[587, 1, 0.3], [845, 0.8, 0.24], [1480, 0.3, 0.12]], 0.5), scrape]),
];
export const kitOf = (id: string) => KITS.find((k) => k.id === id) ?? KITS[0];
/** The closed hat stops the open one, as it does on a real stand. */
export const CLOSED = 4, OPEN = 5;

const ready = new Map<string, Float32Array>();
export function pad(id: string, i: number, sr: number) {
  const k = kitOf(id), key = `${k.id}${i}/${sr}`;
  let x = ready.get(key);
  if (!x) ready.set(key, (x = k.pads[i][1](sr, seeded(i * 977 + k.id.length * 31 + 5))));
  return x;
}
