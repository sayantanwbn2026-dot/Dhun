import { study, type Shape } from "./engine/song";
import type { Song } from "./model";
import { w } from "@/content/say";

/*
  Songs people bring. They are opened here, kept in this browser so a refresh
  loses nothing, and never sent anywhere.
*/
export type Loaded = { buffer: AudioBuffer; shape: Shape; gain: number };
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
/** Lets go of songs no piece uses any more. */
export async function tidy(keep: string[]) { const all = await base("readonly", (s) => s.getAllKeys()); for (const k of all ?? []) if (!keep.includes(String(k))) await base("readwrite", (s) => s.delete(k)); }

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
const settle = async (id: string, buffer: AudioBuffer) => { const f = await study(buffer); open.set(id, { buffer, shape: f.shape, gain: Math.min(3, 0.55 / f.shape.top) }); return f; };

export async function bring(ctx: BaseAudioContext, file: File, say: (s: string) => void): Promise<{ song: Song; key: { root: number; minor: boolean } | null }> {
  if (file.size > (small() ? 250 : 700) * 1e6) throw new Refused(w("That file is too big to open here. Try the sound on its own, as MP3 or M4A."));
  say(w("Opening your song"));
  const bytes = await file.arrayBuffer(), copy = file.size < 80e6 ? new Blob([bytes]) : null, buffer = await decode(ctx, bytes);
  say(w("Finding the beat"));
  const id = `f${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, f = await settle(id, buffer);
  if (copy) void base("readwrite", (s) => s.put(copy, id));
  return { song: { file: id, name: file.name.replace(/\.[^.]+$/, "").replace(/[_\p{C}]/gu, " ").trim().slice(0, 40) || w("Your song"), seconds: buffer.duration, bpm: f.bpm && Math.round(f.bpm * 100) / 100, first: f.first / buffer.sampleRate, fit: false, voice: true }, key: f.key };
}
/** Opens a song again after a refresh. False when this browser doesn't have it. */
export async function again(ctx: BaseAudioContext, id: string) {
  if (open.has(id)) return true;
  const b = await base<Blob>("readonly", (s) => s.get(id));
  if (!b) return false;
  try { await settle(id, await decode(ctx, await b.arrayBuffer())); return true; } catch { return false; }
}

/* ---------- another tempo, the same pitch ---------- */
export const fitOf = (s: Song, bpm: number) => (s.fit && s.bpm ? bpm / s.bpm : 1);
const name = (id: string, speed: number) => `${id}@${speed.toFixed(4)}`;
export function soundOf(s: Song, bpm: number) {
  const f = open.get(s.file);
  if (!f) return null;
  const speed = fitOf(s, bpm), copy = Math.abs(speed - 1) < 0.0005 ? f.buffer : stretched.get(name(s.file, speed));
  return copy ? { buffer: copy, speed: copy === f.buffer ? 1 : speed, rate: 1, gain: f.gain } : { buffer: f.buffer, speed: 1, rate: speed, gain: f.gain };
}
/** Makes the stretched copy. Until it is ready the song simply plays faster or slower. */
export function fit(s: Song, bpm: number) {
  const f = open.get(s.file), speed = fitOf(s, bpm), k = name(s.file, speed);
  if (!f || Math.abs(speed - 1) < 0.0005 || stretched.has(k)) return null;
  let job = busy.get(k);
  if (!job) {
    job = stretch(f.buffer, speed).then((b) => { for (const x of [...stretched.keys()]) if (x.startsWith(`${s.file}@`)) stretched.delete(x); stretched.set(k, b); }).finally(() => busy.delete(k));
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
