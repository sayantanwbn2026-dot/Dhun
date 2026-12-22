import { GROOVES } from "./data";
import { sb, type LineNote, type WavePath } from "./engine/engine";

/*
  A tape link carries the recipe, never the audio, in the part of the address
  that browsers do not send to servers. Whatever arrives is treated as untrusted.
*/
const VERSION = 2, MAX = 1500; // 1 had no tempo and still opens
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/** The beat as one word: letters, numbers, - and _. */
export function recipe() {
  const s = sb.s, b: number[] = [VERSION, s.groove, (s.fast ? 1 : 0) | (s.kit << 1) | (s.tone << 3) | (s.lead << 5), byte((s.pitch + 8) * 15), byte(s.swing * 100), s.echo | (s.follow ? 4 : 0) | ((s.octave + 1) << 3), s.tempo ?? 0];
  for (let i = 0; i < 96; i += 4) b.push(s.grid[i] | (s.grid[i + 1] << 2) | (s.grid[i + 2] << 4) | (s.grid[i + 3] << 6));
  b.push(s.lines.length);
  for (const n of s.lines) b.push(n.s, n.i | (byte(n.v * 15) << 4), byte(n.p * 255));
  b.push(s.paths.length);
  for (const p of s.paths) {
    const every = Math.max(1, Math.ceil(p.pts.length / 48)), pts = p.pts.filter((_, i) => i % every === 0);
    b.push(p.start, byte(p.len * 7), pts.length);
    for (const q of pts) b.push(byte(q.s * 7), byte(q.y), byte(q.x * 255));
  }
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export const makeLink = () => `${location.origin}${location.pathname}#tape=${recipe()}`;

export function readLink(hash: string) {
  const m = /^#tape=([\w-]+)$/.exec(hash);
  if (!m || m[1].length > MAX) return false;
  try {
    const raw = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
    let at = 0;
    const next = (max: number) => {
      if (at >= raw.length) throw new Error("short");
      const v = raw.charCodeAt(at++);
      if (v > max) throw new Error("range");
      return v;
    };
    const version = next(VERSION);
    if (!version) return false;
    const groove = next(GROOVES.length - 1), a = next(127), pitch = next(240) / 15 - 8, swing = next(66) / 100, b = next(31);
    const bpm = version > 1 ? next(180) : 0;
    if (bpm && bpm < 60) return false;
    const kit = (a >> 1) & 3, tone = (a >> 3) & 3, lead = (a >> 5) & 3, echo = b & 3, octave = (b >> 3) - 1;
    if (kit > 2 || tone > 2 || lead > 2 || echo > 2 || octave > 1 || swing < 0.5) return false;
    const grid = new Uint8Array(96);
    for (let i = 0; i < 96; i += 4) { const v = next(255); for (let k = 0; k < 4; k++) { const c = (v >> (k * 2)) & 3; if (c > 2) return false; grid[i + k] = c; } }
    const lines: LineNote[] = Array.from({ length: next(48) }, () => { const st = next(31), iv = next(255); if ((iv & 15) > 12) throw new Error("string"); return { s: st, i: iv & 15, v: Math.max(0.25, (iv >> 4) / 15), p: next(255) / 255, born: -1 }; });
    const paths: WavePath[] = Array.from({ length: next(4) }, (_, id) => {
      const start = next(31), len = next(224) / 7, pts = Array.from({ length: next(48) }, () => ({ s: next(224) / 7, y: next(10), x: next(255) / 255 }));
      if (!pts.length || pts[0].s !== 0) throw new Error("path");
      return { id: -1 - id, start, len: Math.max(0.6, len), pts, born: -1 };
    });
    if (at !== raw.length) return false;
    sb.set({ tempo: bpm && bpm !== GROOVES[groove].bpm ? bpm : null, groove, fast: !!(a & 1), kit: kit as 0 | 1 | 2, tone: tone as 0 | 1 | 2, lead: lead as 0 | 1 | 2, pitch: Math.round(pitch * 10) / 10, swing, echo: echo as 0 | 1 | 2, follow: !!(b & 4), octave: octave as -1 | 0 | 1, grid, edited: true, lines, paths, lineLoop: lines.length > 0, waveLoop: paths.length > 0 });
    sb.light.colors = GROOVES[groove].light;
    return true;
  } catch { return false; }
}
