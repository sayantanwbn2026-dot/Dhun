import { study, type Shape } from "./engine/song";
import type { Own, Song } from "./model";
import { w } from "@/content/say";
import { wavBytes } from "./engine/wav";

/*
  Songs people bring. They are opened here, kept in this browser so a refresh
  loses nothing, and never sent anywhere.
*/
export type Loaded = { buffer: AudioBuffer; gain: number; shape?: Shape };
const open = new Map<string, Loaded>(), stretched = new Map<string, AudioBuffer>(), busy = new Map<string, Promise<void>>();
export const loaded = (id: string) => open.get(id);

function base<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T | undefined>((done) => {
    try {
      const r = indexedDB.open("sideb", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("files");
      r.onerror = () => done(undefined);
      r.onsuccess = () => { const db = r.result, t = db.transaction("files", mode), q = run(t.objectStore("files")); q.onsuccess = () => done(q.result); t.oncomplete = () => db.close(); t.onerror = t.onabort = () => { db.close(); done(undefined); }; };
    } catch { done(undefined); }
  });
}
/** Lets go of the oldest songs and sounds nothing here uses. The newest stay, for pieces kept in an account. */
export async function tidy(keep: string[]) { const all = ((await base("readonly", (s) => s.getAllKeys())) ?? []).map(String).filter((k) => !keep.includes(k)).sort((x, y) => (x.slice(1) < y.slice(1) ? 1 : -1)); for (const k of all.slice(24)) await base("readwrite", (s) => s.delete(k)); }

const small = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 900;
export class Refused extends Error {}
async function decode(ctx: BaseAudioContext, bytes: ArrayBuffer) {
  let b: AudioBuffer;
  try { b = await ctx.decodeAudioData(bytes); } catch { throw new Refused(w("There's no sound in that file this browser can read. MP3, WAV, M4A and MP4 work best.")); }
  const n = Math.min(b.length, b.sampleRate * 60 * (small() ? 6 : 10));
  if (n === b.length && b.numberOfChannels <= 2) return b;
  const out = new AudioBuffer({ numberOfChannels: Math.min(2, b.numberOfChannels), length: n, sampleRate: b.sampleRate });
  for (let c = 0; c < out.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).subarray(0, n) as Float32Array<ArrayBuffer>, c);
  return out;
}
/** Ids that start with s are short sounds, for a pad or an instrument. They have no beat to look for. */
const short = (id: string) => id[0] === "s";
/** Ids that start with p are parts of one song from the splitter. They keep the level they had in it, so together they are the song again. */
const share = (id: string) => id[0] === "p";
const peak = (b: AudioBuffer) => { let top = 0.05; for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) { const a = Math.abs(v); if (a > top) top = a; } return Math.min(4, 0.85 / top); };
const settle = async (id: string, buffer: AudioBuffer) => { const f = await study(buffer); open.set(id, { buffer, shape: f.shape, gain: share(id) ? 1 : Math.min(3, 0.55 / f.shape.top) }); return f; };

export async function bring(ctx: BaseAudioContext, file: File, say: (s: string) => void): Promise<{ song: Song; key: { root: number; minor: boolean } | null }> {
  if (file.size > (small() ? 250 : 700) * 1e6) throw new Refused(w("That file is too big to open here. Try the sound on its own, as MP3 or M4A."));
  say(w("Opening your song"));
  const bytes = await file.arrayBuffer(), copy = file.size < 80e6 ? new Blob([bytes]) : null, buffer = await decode(ctx, bytes);
  say(w("Finding the beat"));
  const id = newId("f"), f = await settle(id, buffer);
  if (copy) void base("readwrite", (s) => s.put(copy, id));
  return { song: { file: id, name: clean(file.name) || w("Your song"), seconds: buffer.duration, bpm: f.bpm && Math.round(f.bpm * 100) / 100, first: f.first / buffer.sampleRate, fit: false, voice: true }, key: f.key };
}
/** Takes in one short sound. Quiet at the start and the end is cut off. */
export async function bringSound(ctx: BaseAudioContext, file: File): Promise<Own> {
  if (file.size > 60e6) throw new Refused(w("That file is too big for one sound. Bring it in as a song, then chop it."));
  const bytes = await file.arrayBuffer(), copy = new Blob([bytes]), buffer = await decode(ctx, bytes), x = buffer.getChannelData(0), least = 0.004, sr = buffer.sampleRate;
  let a = 0, b = x.length - 1; while (a < b && Math.abs(x[a]) < least) a++; while (b > a && Math.abs(x[b]) < least) b--;
  const id = newId("s"); open.set(id, { buffer, gain: peak(buffer) }); await base("readwrite", (s) => s.put(copy, id));
  return { file: id, name: clean(file.name) || w("Your sound"), from: Math.max(0, a / sr - 0.002), to: Math.min(buffer.duration, b / sr + 0.02) };
}
/** Keeps what was recorded here, like a song someone brought. `kept` is false when this browser has no room for it. */
export async function keepTake(x: readonly Float32Array<ArrayBuffer>[], sr: number) {
  const id = newId("r"), buffer = new AudioBuffer({ numberOfChannels: x.length, length: x[0].length, sampleRate: sr }); x.forEach((v, c) => buffer.copyToChannel(v, c));
  await settle(id, buffer); const done = await base("readwrite", (s) => s.put(new Blob([wavBytes(x[0], x[1] ?? null, sr)]), id));
  return { file: id, seconds: buffer.duration, kept: done !== undefined };
}
/** A recording stops here, in seconds, so it always opens again. */
export const mostTape = () => 60 * (small() ? 6 : 10) - 15;
const newId = (kind: "f" | "s" | "r") => `${kind}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
const clean = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[_\p{C}]/gu, " ").trim().slice(0, 40);
/** What a project file carries, and how it comes back. */
export const kept = (id: string) => base<Blob>("readonly", (s) => s.get(id));
export const putBack = (id: string, b: Blob) => base("readwrite", (s) => s.put(b, id));
export const gone = (id: string) => base("readwrite", (s) => s.delete(id));
const turned = new WeakMap<AudioBuffer, AudioBuffer>();
/** The same sound, last moment first. */
export function backwards(b: AudioBuffer) { let r = turned.get(b); if (!r) { r = new AudioBuffer({ numberOfChannels: b.numberOfChannels, length: b.length, sampleRate: b.sampleRate }); for (let c = 0; c < b.numberOfChannels; c++) r.copyToChannel(Float32Array.from(b.getChannelData(c)).reverse(), c); turned.set(b, r); } return r; }

/** Opens a song again after a refresh. False when this browser doesn't have it. */
export async function again(ctx: BaseAudioContext, id: string) {
  if (open.has(id)) return true;
  const b = await base<Blob>("readonly", (s) => s.get(id));
  if (!b) return false;
  try { const x = await decode(ctx, await b.arrayBuffer()); if (short(id)) open.set(id, { buffer: x, gain: peak(x) }); else await settle(id, x); return true; } catch { return false; }
}

/* ---------- another tempo, or another pitch ---------- */
export const fitOf = (s: Song, bpm: number) => (s.fit && s.bpm ? bpm / s.bpm : 1);
const pitchOf = (s: Song) => 2 ** ((s.pitch ?? 0) / 12), name = (id: string, speed: number) => `${id}@${speed.toFixed(4)}`;
/** The song as it should sound now. A copy laid out for the new length, played faster or slower, gives any pitch at any speed. */
export function soundOf(s: Song, bpm: number) {
  const f = open.get(s.file);
  if (!f) return null;
  const speed = fitOf(s, bpm), rate = pitchOf(s), lay = speed / rate, copy = Math.abs(lay - 1) < 0.0005 ? f.buffer : stretched.get(name(s.file, lay));
  return copy ? { buffer: copy, speed: copy === f.buffer ? 1 : lay, rate, gain: f.gain } : { buffer: f.buffer, speed: 1, rate: speed, gain: f.gain };
}
/** Makes the copy. Until it is ready the song simply plays faster or slower. */
export function fit(s: Song, bpm: number) {
  const f = open.get(s.file), lay = fitOf(s, bpm) / pitchOf(s), k = name(s.file, lay);
  if (!f || Math.abs(lay - 1) < 0.0005 || stretched.has(k)) return null;
  let job = busy.get(k);
  if (!job) {
    // The last three copies of a song stay, for two layers of it in different keys.
    job = stretch(f.buffer, lay).then((b) => { for (const x of [...stretched.keys()].filter((x) => x.startsWith(`${s.file}@`)).slice(0, -2)) stretched.delete(x); stretched.set(k, b); }).finally(() => busy.delete(k));
    busy.set(k, job);
  }
  return job;
}
/** Lays short pieces of the song closer together or further apart, each one slid to where it joins the last best. */
export async function stretch(b: AudioBuffer, speed: number) {
  const N = 2048, H = N / 2, S = 512, D = 4, len = Math.ceil(b.length / speed), chans = b.numberOfChannels, ins = Array.from({ length: chans }, (_, c) => b.getChannelData(c)), outs = ins.map(() => new Float32Array(len + N));
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)), m = new Float32Array(Math.floor(b.length / D));
  for (let i = 0; i < m.length; i++) { let v = 0; for (let j = 0; j < D; j++) for (const x of ins) v += x[i * D + j]; m[i] = v; }
  const M = H / D, like = (p: number, q: number) => { let xy = 0, yy = 1e-9; for (let i = 0; i < M; i++) { const y = m[p + i] ?? 0; xy += y * (m[q + i] ?? 0); yy += y * y; } return xy / Math.sqrt(yy); };
  let was = 0;
  for (let k = 0; k * H < len; k++) {
    const ideal = Math.round(k * H * speed); let at = ideal;
    if (k) { const next = Math.floor((was + H) / D); let best = -Infinity; for (let d = -S / D; d <= S / D; d++) { const p = Math.floor(ideal / D) + d; if (p < 0 || p + M > m.length) continue; const v = like(p, next); if (v > best) { best = v; at = p * D; } } }
    was = at;
    ins.forEach((x, c) => { const o = outs[c], to = k * H; for (let i = 0; i < N; i++) { const v = x[at + i]; if (v !== undefined) o[to + i] += v * (k ? win[i] : i < H ? 1 : win[i]); } });
    if (k % 400 === 399) await new Promise((ok) => setTimeout(ok, 0));
  }
  const out = new AudioBuffer({ numberOfChannels: chans, length: len, sampleRate: b.sampleRate });
  outs.forEach((o, c) => out.copyToChannel(o.subarray(0, len), c));
  return out;
}
