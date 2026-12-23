import { DESIGN_START } from "./defaults";
import type { DesignDoc } from "./types";

const VARS: Record<keyof DesignDoc["colours"], string> = { ink: "--ink", ink2: "--ink-2", paper: "--paper", signal: "--signal", yellow: "--yellow", amber: "--amber", peach: "--peach", orange: "--orange", lilac: "--lilac", muted: "--muted", track: "--track" };
/** Only what differs from tokens.css, so an untouched design adds nothing to the page. */
export function designCss(d: DesignDoc) {
  const s = DESIGN_START, out: string[] = [];
  for (const [k, name] of Object.entries(VARS) as [keyof DesignDoc["colours"], string][]) if (d.colours[k] !== s.colours[k]) out.push(`${name}:${d.colours[k]}`);
  if (d.text !== s.text) out.push(`--k-text:${d.text / 100}`);
  if (d.heads !== s.heads) out.push(`--k-head:${d.heads / 100}`);
  if (d.room !== s.room) out.push(`--k-room:${d.room / 100}`);
  if (d.weight !== s.weight) out.push(`--w-head:${d.weight}`);
  return out.length ? `html:root{${out.join(";")}}` : "";
}
