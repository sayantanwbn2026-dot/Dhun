import { useEffect, useRef, useState } from "react";
import { w } from "@/content/say";
import { Btn, Menu, Slider, saveFile, under, type Act } from "@/sideb/view/parts";
import { board, useBoard } from "../board";
import { BANK, LEVEL, slotOf } from "../kit";
import { useSort } from "./bits";

const fileName = (n: string) => `${n.trim().replace(/[^\p{L}\p{N} _-]+/gu, "") || "patch"}.json`;
/** Every patch there is, four to a bank, as on the floor. */
export function Patches({ done }: { done?: () => void }) {
  const s = useBoard(), at = board.at, list = useRef<HTMLOListElement>(null), file = useRef<HTMLInputElement>(null), [menu, setMenu] = useState<{ i: number; at: ReturnType<typeof under> } | null>(null), sort = useSort("y", (a, b) => board.shift(a, b));
  useEffect(() => { list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" }); }, [at]);
  const acts = (i: number): Act[] => i < 0 ? [{ name: w("Open patches from a file"), run: () => file.current?.click() }, { name: w("Save all patches to a file"), run: () => saveFile(board.file(), "dhun-guitar-patches.json") }]
    : [{ name: w("Duplicate"), run: () => board.copy(i) }, { name: w("Move up"), off: !i, run: () => board.shift(i, i - 1) }, { name: w("Move down"), off: i === s.patches.length - 1, run: () => board.shift(i, i + 1) }, { name: w("Save to a file"), run: () => saveFile(board.file(i), fileName(s.patches[i].name)) }, { name: w("Delete"), apart: true, off: s.patches.length < 2, run: () => board.remove(i) }];
  return (
    <section className="rg-list" aria-label={w("Patches")}>
      {done && <div className="rg-this"><label className="sh-name"><span>{w("Name of the patch")}</span><input value={s.edit.name} maxLength={24} spellCheck={false} onChange={(e) => board.name(e.target.value)} /></label>
        <Slider label={w("Patch level")} min={LEVEL[0]} max={LEVEL[1]} step={0.5} rest={0} value={s.edit.level} text={`${s.edit.level > 0 ? "+" : ""}${s.edit.level.toFixed(1)} dB`.replace("-", "−")} onChange={(v) => board.level((v - LEVEL[0]) / (LEVEL[1] - LEVEL[0]))} />
        <Slider label={w("Tempo")} min={30} max={300} step={1} rest={120} value={s.edit.bpm} text={`${s.edit.bpm} BPM`} onChange={(v) => board.tempo(v)} /></div>}
      <div className="rg-list-top"><h2>{w("Patches")}</h2><Btn icon="add" label={w("New patch")} onClick={() => { board.create(); done?.(); }} /><Btn icon="more" label={w("Files")} aria-haspopup="menu" onClick={(e) => setMenu({ i: -1, at: under(e.currentTarget) })} /></div>
      <ol ref={list} data-lenis-prevent="">
        {s.patches.map((p, i) => <li key={p.id} data-sort="" data-first={i % BANK === 0 || undefined} data-drag={sort.dragging === i || undefined} aria-current={i === at || undefined} style={sort.style(i)} onPointerDown={sort.start(i)} onClickCapture={sort.click} onContextMenu={(e) => { e.preventDefault(); setMenu({ i, at: { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY, width: 0 } }); }}>
          <button type="button" onClick={() => { board.go(i); done?.(); }}><small>{slotOf(i)}</small><span>{(i === at ? s.edit.name : p.name) || w("No name")}</span>{s.drafts[p.id] && <i role="img" aria-label={w("Has changes that aren't saved")} />}</button>
          <span data-still=""><Btn icon="more" label={w("More for {name}", { name: p.name })} aria-haspopup="menu" onClick={(e) => setMenu({ i, at: under(e.currentTarget) })} /></span>
        </li>)}
      </ol>
      <input ref={file} type="file" hidden accept="application/json,.json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void board.bring(f); done?.(); }} />
      {menu && <Menu at={menu.at} label={w("Patch")} acts={acts(menu.i)} close={() => setMenu(null)} />}
    </section>
  );
}
