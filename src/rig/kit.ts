import { k } from "@/content/say";

/*
  THE PEDALS
  What every pedal is called, which dials it has and what they say. A dial is
  kept as 0 to 1, a choice as its place in the list, and `real` turns either
  into the number the engine works with.
*/
export type Kind = "gate" | "comp" | "wah" | "pitch" | "drive" | "drive2" | "amp" | "cab" | "eq" | "mod" | "delay" | "reverb";
export type Dial = { name: string; def: number; pick?: readonly string[]; /** Rests in the middle. */ mid?: boolean; real: (v: number) => number; show: (v: number) => string };
export type Pedal = { kind: Kind; name: string; about: string; hue: string; dials: readonly Dial[] };

const line = (a: number, b: number) => (v: number) => a + (b - a) * v, curve = (a: number, b: number) => (v: number) => a * (b / a) ** v;
const minus = (s: string) => s.replace("-", "−"), pc = (v: number) => `${Math.round(v * 100)}%`, ten = (v: number) => (v * 10).toFixed(1);
const hz = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)} kHz` : `${Math.round(n)} Hz`), ms = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(2)} s` : `${n < 10 ? n.toFixed(1) : Math.round(n)} ms`), db = (n: number) => minus(`${n > 0.05 ? "+" : ""}${n.toFixed(1)} dB`);
const dial = (name: string, def: number, real: (v: number) => number, show: (n: number, v: number) => string, mid?: boolean): Dial => ({ name, def, real, show: (v) => show(real(v), v), mid });
const plain = (name: string, def: number, mid?: boolean) => dial(name, def, (v) => v, (_, v) => ten(v), mid), part = (name: string, def: number) => dial(name, def, (v) => v, (_, v) => pc(v));
const loud = (name: string, a: number, b: number, def: number) => dial(name, (def - a) / (b - a), line(a, b), db, true);
const pick = (name: string, list: readonly string[], def = 0): Dial => ({ name, def, pick: list, real: (v) => v, show: (v) => list[v] });
const DRIVES = [k("Clean boost"), k("Overdrive"), k("Distortion"), k("Fuzz")] as const;
const drive = (kind: Kind, name: string, about: string, type: number, hue: string): Pedal => ({ kind, name, about, hue, dials: [pick(k("Type"), DRIVES, type), plain(k("Drive"), 0.4), plain(k("Tone"), 0.55), loud(k("Level"), -18, 18, 0)] });

/** How long an echo is, when it follows the tempo. Beats. */
export const NOTES = [0, 1, 0.75, 0.5, 2 / 3, 1 / 3, 0.25, 2] as const;
export const PEDALS: readonly Pedal[] = [
  { kind: "gate", name: k("Noise gate"), about: k("Silence between the notes"), hue: "#c9c9cd", dials: [dial(k("Threshold"), 0.35, line(-80, -25), db), dial(k("Release"), 0.45, curve(20, 600), ms)] },
  { kind: "comp", name: k("Compressor"), about: k("Evens it out, holds notes longer"), hue: "#b9b4cc", dials: [plain(k("Sustain"), 0.45), dial(k("Attack"), 0.5, curve(0.5, 60), ms), loud(k("Level"), -12, 12, 0)] },
  { kind: "wah", name: k("Wah"), about: k("With a foot pedal, or by how hard you play"), hue: "#fca272", dials: [pick(k("Moved by"), [k("Foot pedal"), k("Your playing")], 0), part(k("Position"), 0.5), plain(k("Sensitivity"), 0.5), plain(k("Sharpness"), 0.5)] },
  { kind: "pitch", name: k("Pitch"), about: k("An octave, or any step, beside your note"), hue: "#9b7bff", dials: [{ name: k("Steps"), def: 0, real: (v) => Math.round(line(-12, 12)(v)), show: (v) => { const n = Math.round(line(-12, 12)(v)); return n ? minus(`${n > 0 ? "+" : ""}${n}`) : "0"; }, mid: true }, part(k("Shifted"), 0.6), part(k("Your note"), 1)] },
  drive("drive", k("Drive 1"), k("Boost, overdrive, distortion or fuzz"), 1, "#f79b34"),
  drive("drive2", k("Drive 2"), k("A second one, for solos"), 0, "#f79b34"),
  { kind: "amp", name: k("Amp"), about: k("Five amplifiers, from clean to heavy"), hue: "#f2fb56", dials: [pick(k("Amp"), [k("Clean"), k("Crunch"), k("Lead"), k("High gain"), k("Bass")], 0), plain(k("Gain"), 0.4), plain(k("Bass"), 0.5, true), plain(k("Middle"), 0.5, true), plain(k("Treble"), 0.5, true), plain(k("Presence"), 0.4), loud(k("Volume"), -18, 12, 0)] },
  { kind: "cab", name: k("Cabinet"), about: k("The speaker, and the microphone in front of it"), hue: "#f2fb56", dials: [pick(k("Speaker"), [k("Open 1x12"), k("Combo 2x12"), k("Stack 4x12"), k("Bass 4x10"), k("Acoustic body"), k("Your own")], 1), plain(k("Microphone"), 0.5, true), dial(k("Low cut"), 0.2, curve(20, 400), hz), dial(k("High cut"), 0.75, curve(2000, 16000), hz)] },
  { kind: "eq", name: k("Equaliser"), about: k("Shape the sound, or make it fit the band"), hue: "#b9b4cc", dials: [loud(k("Low"), -15, 15, 0), loud(k("Low middle"), -15, 15, 0), loud(k("High middle"), -15, 15, 0), loud(k("High"), -15, 15, 0), loud(k("Level"), -15, 15, 0)] },
  { kind: "mod", name: k("Modulation"), about: k("Chorus, flanger, phaser and more"), hue: "#9b7bff", dials: [pick(k("Type"), [k("Chorus"), k("Flanger"), k("Phaser"), k("Tremolo"), k("Vibrato"), k("Rotary")]), dial(k("Rate"), 0.4, curve(0.08, 10), (n) => `${n.toFixed(n < 1 ? 2 : 1)} Hz`), plain(k("Depth"), 0.5), part(k("Mix"), 0.5)] },
  { kind: "delay", name: k("Delay"), about: k("Echoes, by the clock or in time with the song"), hue: "#fca272", dials: [pick(k("Type"), [k("Digital"), k("Tape"), k("Left and right")]), pick(k("Follows"), [k("The dial"), "1/4", k("1/8 dotted"), "1/8", k("1/4 triplet"), k("1/8 triplet"), "1/16", "1/2"]), dial(k("Time"), 0.62, curve(30, 2000), ms), dial(k("Repeats"), 0.35, line(0, 0.92), (_, v) => pc(v)), plain(k("Tone"), 0.6), part(k("Mix"), 0.25)] },
  { kind: "reverb", name: k("Reverb"), about: k("The room you play in"), hue: "#fcfcfc", dials: [pick(k("Type"), [k("Room"), k("Plate"), k("Hall"), k("Spring"), k("Shimmer")]), dial(k("Length"), 0.4, curve(0.3, 14), (n) => `${n.toFixed(1)} s`), plain(k("Tone"), 0.55), dial(k("Before it starts"), 0.12, line(0, 160), ms), part(k("Mix"), 0.2)] },
];
export const KINDS = PEDALS.map((p) => p.kind), pedalOf = (kind: Kind) => PEDALS.find((p) => p.kind === kind)!;
/** Echo time in milliseconds: from its dial, or from the tempo. */
export const echoOf = (v: readonly number[], bpm: number) => { const n = NOTES[v[1]] ?? 0, d = pedalOf("delay").dials[2]; return n ? Math.min(2000, (60000 / bpm) * n) : d.real(v[2]); };
/** What the engine gets for one pedal. */
export function realOf(kind: Kind, v: readonly number[], bpm: number): number[] {
  const all = pedalOf(kind).dials.map((d, i) => d.real(v[i])); if (kind !== "delay") return all; return [all[0], echoOf(v, bpm), all[3], all[4], all[5]];
}

/* ---------- a patch ---------- */
export type Patch = { id: number; name: string; order: Kind[]; on: Kind[]; knobs: Partial<Record<Kind, number[]>>; /** How loud it is, dB. */ level: number; bpm: number };
export const NAME = 24, MOST_PATCHES = 128, BANK = 4, LEVEL = [-20, 12] as const;
export const blank = (id = 0, name = ""): Patch => ({ id, name, order: ["amp", "cab"], on: ["amp", "cab"], knobs: {}, level: 0, bpm: 120 });
export const dialsOf = (p: Patch, kind: Kind) => { const v = p.knobs[kind]; return pedalOf(kind).dials.map((d, i) => v?.[i] ?? d.def); };
const num = (v: unknown, a: number, b: number, def: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : def);
/** A patch from a file or from an older visit. Whatever doesn't fit is left out. */
export function clean(x: unknown, id: number): Patch | null {
  if (!x || typeof x !== "object") return null; const o = x as Record<string, unknown>, some = (l: unknown) => (Array.isArray(l) ? [...new Set(l.filter((q): q is Kind => KINDS.includes(q as Kind)))] : []);
  const order = some(o.order), knobs: Patch["knobs"] = {}, ks = (o.knobs && typeof o.knobs === "object" ? o.knobs : {}) as Record<string, unknown>;
  for (const p of PEDALS) { const v = ks[p.kind]; if (Array.isArray(v)) knobs[p.kind] = p.dials.map((d, i) => (d.pick ? Math.round(num(v[i], 0, d.pick.length - 1, d.def)) : Math.round(num(v[i], 0, 1, d.def) * 1000) / 1000)); }
  return { id, name: typeof o.name === "string" ? [...o.name.replace(/[\u0000-\u001f\u007f]/g, " ").trim()].slice(0, NAME).join("") : "", order, on: some(o.on).filter((q) => order.includes(q)), knobs, level: Math.round(num(o.level, LEVEL[0], LEVEL[1], 0) * 10) / 10, bpm: Math.round(num(o.bpm, 30, 300, 120)) };
}
/** 1A, 1B, 1C, 1D, 2A: how pedalboards count. */
export const slotOf = (i: number) => `${Math.floor(i / BANK) + 1}${"ABCD"[i % BANK]}`;
export const same = (a: Patch, b: Patch) => { const f = (p: Patch) => JSON.stringify([p.name, p.order, KINDS.filter((q) => p.on.includes(q)), p.order.map((q) => dialsOf(p, q)), p.level, p.bpm]); return f(a) === f(b); };

/* ---------- ready ones ---------- */
/** A dial by the number it shows. */
const at = (kind: Kind, i: number, want: number) => { const d = pedalOf(kind).dials[i]; if (d.pick) return want; let a = 0, b = 1; for (let n = 0; n < 24; n++) { const m = (a + b) / 2; if (d.real(m) < want) a = m; else b = m; } return Math.round(((a + b) / 2) * 1000) / 1000; };
const K = (kind: Kind, ...v: number[]) => ({ [kind]: v.map((x, i) => at(kind, i, x)) }) as Patch["knobs"];
const P = (name: string, order: string, knobs: Patch["knobs"][], level = 0, bpm = 120): Omit<Patch, "id"> => { const all = order.split(" "), of = (s: string) => s.replace("-", "") as Kind; return { name, order: all.map(of), on: all.filter((s) => s[0] !== "-").map(of), knobs: Object.assign({}, ...knobs) as Patch["knobs"], level, bpm }; };
export const READY: readonly Omit<Patch, "id">[] = [
  P("Glass Clean", "comp amp cab -mod -delay reverb", [K("comp", 0.35, 8, 0), K("amp", 0, 0.3, 0.5, 0.45, 0.6, 0.45, 0), K("cab", 1, 0.55, 60, 9000), K("mod", 0, 0.7, 0.45, 0.45), K("delay", 0, 0, 380, 0.25, 0.6, 0.2), K("reverb", 1, 1.8, 0.6, 15, 0.2)], -3),
  P("Edge of Rain", "comp -drive amp cab mod delay reverb", [K("comp", 0.4, 10, 0), K("amp", 1, 0.2, 0.45, 0.55, 0.6, 0.5, 0), K("cab", 1, 0.55, 80, 9000), K("mod", 0, 0.5, 0.35, 0.35), K("delay", 0, 2, 400, 0.38, 0.55, 0.28), K("reverb", 2, 2.6, 0.5, 20, 0.2)], -2.9, 118),
  P("Street Crunch", "gate -drive2 amp cab eq -delay reverb", [K("gate", -62, 120), K("drive2", 0, 0.5, 0.6, 3), K("amp", 1, 0.55, 0.5, 0.6, 0.55, 0.45, 0), K("cab", 1, 0.5, 80, 8000), K("eq", 0, -1.5, 2, 0, 0), K("delay", 1, 0, 340, 0.25, 0.5, 0.2), K("reverb", 0, 0.9, 0.5, 5, 0.14)], -2.2),
  P("Solo Night", "gate drive2 amp cab eq delay reverb", [K("gate", -60, 160), K("drive2", 1, 0.35, 0.6, 1), K("amp", 2, 0.6, 0.5, 0.65, 0.55, 0.4, 0), K("cab", 2, 0.5, 90, 7500), K("eq", -1, 0, 2.5, 0, 1), K("delay", 1, 1, 420, 0.36, 0.45, 0.26), K("reverb", 2, 2.4, 0.5, 25, 0.2)], -3, 100),
  P("Iron Gate", "gate drive amp cab eq -reverb", [K("gate", -50, 45), K("drive", 1, 0.08, 0.7, 2), K("amp", 3, 0.6, 0.55, 0.42, 0.6, 0.5, 0), K("cab", 2, 0.55, 95, 7200), K("eq", 1, -3, 1.5, 0.5, 0), K("reverb", 0, 0.7, 0.4, 0, 0.1)], -0.8),
  P("Fuzz Garden", "gate drive amp cab -mod delay reverb", [K("gate", -58, 140), K("drive", 3, 0.6, 0.55, 0), K("amp", 0, 0.45, 0.5, 0.6, 0.5, 0.35, 0), K("cab", 0, 0.45, 80, 6500), K("mod", 2, 0.4, 0.7, 0.6), K("delay", 1, 0, 330, 0.3, 0.4, 0.18), K("reverb", 3, 1.6, 0.5, 0, 0.18)], -5.1),
  P("Wide Sky", "comp -drive amp cab mod delay reverb", [K("comp", 0.5, 14, 0), K("drive", 1, 0.25, 0.5, 0), K("amp", 0, 0.3, 0.45, 0.45, 0.55, 0.4, 0), K("cab", 1, 0.5, 110, 9000), K("mod", 0, 0.35, 0.5, 0.4), K("delay", 2, 2, 450, 0.52, 0.5, 0.36), K("reverb", 4, 7, 0.5, 40, 0.42)], -3.9, 84),
  P("Quick Wah", "comp wah amp cab -mod reverb", [K("comp", 0.4, 6, 0), K("wah", 1, 0.25, 0.55, 0.5), K("amp", 1, 0.12, 0.45, 0.5, 0.6, 0.5, 0), K("cab", 1, 0.55, 90, 9000), K("mod", 2, 0.5, 0.5, 0.5), K("reverb", 0, 0.8, 0.5, 0, 0.12)], -4.8),
  P("Slap Echo", "comp amp cab -mod delay reverb", [K("comp", 0.35, 8, 0), K("amp", 1, 0.22, 0.5, 0.5, 0.6, 0.45, 0), K("cab", 0, 0.55, 80, 8500), K("mod", 3, 5, 0.6, 0.7), K("delay", 1, 0, 120, 0.12, 0.6, 0.34), K("reverb", 3, 1.6, 0.6, 0, 0.22)], -4.4),
  P("Wooden Room", "comp eq cab -mod reverb", [K("comp", 0.3, 12, 2), K("eq", 1, -2, 0, 2.5, 3), K("cab", 4, 0.5, 70, 15000), K("mod", 0, 0.5, 0.3, 0.3), K("reverb", 2, 1.8, 0.6, 12, 0.2)], -4.3),
  P("Low End", "gate comp amp cab eq", [K("gate", -64, 160), K("comp", 0.55, 14, 0), K("amp", 4, 0.4, 0.55, 0.5, 0.5, 0.35, 0), K("cab", 3, 0.5, 35, 6000), K("eq", 0, 0, 1.5, 0, 0)], -2.3),
  P("Octave Lead", "gate pitch drive amp cab delay reverb", [K("gate", -58, 140), K("pitch", -12, 0.55, 1), K("drive", 1, 0.45, 0.55, 0), K("amp", 2, 0.45, 0.45, 0.6, 0.55, 0.4, 0), K("cab", 2, 0.5, 90, 7500), K("delay", 0, 1, 400, 0.3, 0.5, 0.2), K("reverb", 1, 1.8, 0.5, 10, 0.18)], 0.4, 110),
];
export const ready = () => READY.map((p, i): Patch => ({ ...structuredClone(p) as Omit<Patch, "id">, id: i + 1 }));
