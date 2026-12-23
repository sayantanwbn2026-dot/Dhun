import { goodPicture } from "./Pic";
import { goodLink } from "./rich";
import type { Values } from "./types";

/*
  What can be changed, and what counts as a right answer. /admin draws its forms
  from these, and the server runs clean() on everything it saves and everything
  it reads, so a page always gets the shape it expects.
*/
type Base = { label: string; tip?: string; /** Only shown when another choice in the same group is this. */ when?: [key: string, is: unknown] };
export type Field = Base & (
  | { t: "line" | "area" | "rich"; max?: number; /** Left empty, it counts as "not set". */ none?: true; /** Extra words that fill themselves in here. */ fill?: string[] }
  | { t: "picture" } | { t: "link" } | { t: "switch" } | { t: "colour" } | { t: "country" } | { t: "page" } | { t: "currency" }
  | { t: "anchor" }
  | { t: "pick"; of: [value: string | number | null, label: string][] }
  | { t: "number"; min: number; max: number; step?: number; unit?: string; none?: true; slide?: true }
  | { t: "money"; currency: string; none?: true }
  | { t: "list"; of: Fields; one: string; max: number; /** Which part names a row while it is closed. */ head: string; /** Rows can be edited but not added, removed or moved. */ fixed?: true; /** Many rows of short values, shown as a table. */ table?: true }
  | { t: "group"; of: Fields }
  | { t: "kept" } // carried along, never shown
);
export type Fields = Record<string, Field>;

const COLOUR = /^#[0-9a-f]{6}$/;
const text = (v: string, one: boolean, max: number) => v.replace(/\r\n?/g, "\n").replace(one ? /[\p{Cc}\p{Zl}\p{Zp}]+/gu : /[^\P{Cc}\n]|[\p{Zl}\p{Zp}]/gu, one ? " " : "").slice(0, max);
export const MAX = { line: 300, area: 1200, rich: 12_000 };

/** A new, empty row. */
export function blank(fields: Fields): Values {
  return Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, empty(f)]));
}
function empty(f: Field): unknown {
  switch (f.t) {
    case "line": case "area": case "rich": return f.none ? null : "";
    case "switch": return false;
    case "colour": return "#fcfcfc";
    case "country": return "US";
    case "currency": return "USD";
    case "pick": return f.of[0][0];
    case "number": return f.none ? null : f.min;
    case "money": return null;
    case "list": return [];
    case "group": return blank(f.of);
    case "kept": return null;
    default: return "";
  }
}
function one(f: Field, v: unknown, start: unknown): unknown {
  switch (f.t) {
    case "line": case "area": case "rich":
      if (typeof v === "string") { const s = text(v, f.t === "line", f.max ?? MAX[f.t]); return f.none && !s.trim() ? null : s; }
      return f.none && v === null ? null : start;
    case "switch": return typeof v === "boolean" ? v : start;
    case "colour": return typeof v === "string" && COLOUR.test(v.toLowerCase()) ? v.toLowerCase() : start;
    case "picture": return typeof v === "string" && goodPicture(v) ? v : start;
    case "link": return v === "" || (typeof v === "string" && v.length <= 500 && goodLink(v)) ? v : start;
    case "anchor": return v === "" || (typeof v === "string" && /^[a-z][a-z0-9-]{0,40}$/.test(v)) ? v : start;
    case "page": return typeof v === "string" && /^[a-z0-9-]{0,60}$/.test(v) ? v : start;
    case "country": return typeof v === "string" && /^[A-Z]{2}$/.test(v) ? v : start;
    case "currency": return typeof v === "string" && /^[A-Z]{3}$/.test(v) ? v : start;
    case "pick": return f.of.some(([x]) => x === v) ? v : start;
    case "number":
      if (typeof v === "number" && Number.isFinite(v)) return Math.min(f.max, Math.max(f.min, v));
      return f.none && v === null ? null : start;
    case "money": return typeof v === "number" && Number.isInteger(v) && v > 0 && v < 10_000_000 ? v : f.none && v === null ? null : start;
    case "list": {
      if (!Array.isArray(v)) return start;
      const was = start as Values[];
      if (f.fixed) return was.map((s, i) => clean(f.of, v[i], s));
      return v.slice(0, f.max).filter((x) => x && typeof x === "object").map((x) => clean(f.of, x, blank(f.of)));
    }
    case "group": return clean(f.of, v, start as Values);
    case "kept": return start;
  }
}
/** Exactly the known parts, each of them right. Anything missing or wrong becomes what `start` has. */
export function clean(fields: Fields, v: unknown, start: Values): Values {
  const from = v && typeof v === "object" && !Array.isArray(v) ? (v as Values) : {};
  return Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, one(f, from[k], start[k] ?? empty(f))]));
}
