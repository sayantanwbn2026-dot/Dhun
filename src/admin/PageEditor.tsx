import { useEffect, useRef, useState, type ReactNode } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { KINDS, LOOK_FIELDS, MOST_BLOCKS, PAGE_FIELDS } from "@/content/schema";
import type { Fields } from "@/content/fields";
import { sayPlain } from "@/content/say";
import { pathOf } from "@/content/store";
import type { Block, Look, PageDoc, Values } from "@/content/types";
import { Form, Tip } from "./Fields";
import { Glyph } from "./Glyph";
import { Address, Delete, History, NewPage, isFixed, makeBlock } from "./Dialogs";
import { change, pageOf, say, useAdmin } from "./state";

const some = (f: Fields, keys: string[]) => Object.fromEntries(keys.map((k) => [k, f[k]]));
/** The first words a visitor would read in it, so two of the same kind can be told apart. */
const about = (b: Block) => sayPlain(String([b.v.thin && `${b.v.thin} ${b.v.word}`, b.v.title, b.v.text, b.v.inTitle, b.v.caption, b.v.alt].find((t) => typeof t === "string" && t.trim()) ?? "")).replace(/[*#]|\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").slice(0, 80);

export function Head({ title, back, to = "Sections", children }: { title: string; back?: () => void; /** Where Back leads. */ to?: string; children?: ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus({ preventScroll: true }); }, [title]);
  return <header className="ad-head">{back && <button type="button" className="ad-back" onClick={back}><svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M8 1.5L3.5 6 8 10.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>{to}</button>}<h1 ref={h} tabIndex={-1}>{title}</h1>{children}</header>;
}

/** `sec` is what is open: "" for the list, "page" for the page's own settings, "add" or "add:<id>" for a new section, or a section's id. */
export function PageEditor({ id, sec, go, open }: { id: string; sec: string; go: (sec: string) => void; open: (id: string) => void }) {
  useAdmin();
  const page = pageOf(id), blocks = page.blocks, [box, setBox] = useState<"" | "copy" | "address" | "history" | "delete">("");
  const set = (p: Partial<PageDoc>, tag?: string) => change(id, { ...page, ...p }, tag && `${id}${tag}`);
  const setBlocks = (b: Block[], tag?: string) => set({ blocks: b }, tag);
  const own = !isFixed(id), slug = id.slice(5), path = pathOf(slug), i = blocks.findIndex((b) => b.id === sec);

  if (i >= 0) return <SectionEditor key={sec} b={blocks[i]} at={i} of={blocks.length} go={go}
    set={(b, tag) => setBlocks(blocks.map((x, j) => (j === i ? b : x)), tag && `.${b.id}${tag}`)}
    move={(d) => { const b = [...blocks]; b.splice(i + d, 0, ...b.splice(i, 1)); setBlocks(b); }}
    copy={() => { const b = structuredClone(blocks[i]); b.id = makeBlock(b.type).id; b.look.anchor = ""; setBlocks([...blocks.slice(0, i + 1), b, ...blocks.slice(i + 1)]); go(b.id); }}
    drop={() => { setBlocks(blocks.filter((_, j) => j !== i)); go(""); say("Section removed. Undo brings it back."); }} />;

  if (sec.startsWith("add")) return <AddSection back={() => go("")} onAdd={(kind) => { const b = makeBlock(kind), after = blocks.findIndex((x) => x.id === sec.slice(4)), at = after >= 0 ? after + 1 : kind === "hero" ? 0 : blocks.length; setBlocks([...blocks.slice(0, at), b, ...blocks.slice(at)]); go(b.id); }} />;

  const studio = slug === "side-b";
  if (sec === "page") return (
    <>
      <Head title="Page settings" back={() => go("")} />
      <div className="ad-body">
        <Form fields={some(PAGE_FIELDS, own ? ["name", "kind"] : ["name"])} v={page} onChange={(v, tag) => set(v, tag)} />
        <div className="ad-group"><h2>Address</h2><div className="ad-row"><p>{path}</p>{own && <button type="button" className="link" onClick={() => setBox("address")}>Change</button>}</div></div>
        {!studio && <div className="ad-group"><h2>On this page</h2><Form fields={some(PAGE_FIELDS, ["bar", "end", "buy"])} v={page} onChange={(v, tag) => set(v, tag)} /></div>}
        <div className="ad-group"><h2>In search results and shared links</h2><Found p={page} path={path} /><Form fields={some(PAGE_FIELDS, ["title", "text", "image", "find"])} v={page} onChange={(v, tag) => set(v, tag)} /></div>
        <Form fields={some(PAGE_FIELDS, ["card"])} v={page} onChange={(v, tag) => set(v, tag)} />
        <div className="ad-group"><h2>More</h2><div className="ad-acts">
          <button type="button" className="link" onClick={() => setBox("history")}>Earlier versions</button>
          {!studio && <button type="button" className="link" onClick={() => setBox("copy")}>Copy this page</button>}
          {own && <button type="button" className="link" onClick={() => setBox("delete")}>Delete this page</button>}
        </div></div>
      </div>
      {box === "copy" && <NewPage copy={id} onClose={() => setBox("")} onOpen={open} />}
      {box === "address" && <Address id={id} onClose={() => setBox("")} onOpen={open} />}
      {box === "history" && <History id={id} onClose={() => setBox("")} />}
      {box === "delete" && <Delete id={id} onClose={() => setBox("")} onDone={() => open("page:home")} />}
    </>
  );

  return (
    <>
      <Head title={page.name}><button type="button" className="link" onClick={() => go("page")}>Page settings</button></Head>
      <div className="ad-body">
        {studio ? <p>The music maker fills this page, so it has no sections. Its name and search texts are in Page settings, and its labels are under Other words.</p> : <>
          <Reorder.Group axis="y" as="ol" className="ad-secs" values={blocks.map((b) => b.id)} onReorder={(ids: string[]) => setBlocks(ids.map((x) => blocks.find((b) => b.id === x)!), ".order")}>
            {blocks.map((b, n) => <Row key={b.id} b={b} n={n} of={blocks.length} open={() => go(b.id)} show={() => setBlocks(blocks.map((x) => (x.id === b.id ? { ...x, on: !x.on } : x)))} move={(d) => { const l = [...blocks]; l.splice(n + d, 0, ...l.splice(n, 1)); setBlocks(l); }} />)}
          </Reorder.Group>
          {!blocks.length && <p>This page is empty. Add its first section.</p>}
          {blocks.length < MOST_BLOCKS ? <button type="button" className="ad-add" onClick={() => go("add")}>Add a section</button> : <Tip>That is as many sections as one page can have.</Tip>}
        </>}
      </div>
    </>
  );
}

function Row({ b, n, of, open, show, move }: { b: Block; n: number; of: number; open: () => void; show: () => void; move: (d: number) => void }) {
  const drag = useDragControls(), kind = KINDS[b.type], line = about(b);
  return (
    <Reorder.Item as="li" value={b.id} dragListener={false} dragControls={drag} className="ad-sec" data-off={!b.on || undefined} whileDrag={{ zIndex: 5 }}>
      <button type="button" className="ad-grip" aria-label={`${kind.name}, ${n + 1} of ${of}. Drag, or use the arrow keys, to move it.`} onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus(); drag.start(e); }}
        onKeyDown={(e) => { const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!d) return; e.preventDefault(); if (n + d >= 0 && n + d < of) { const el = e.currentTarget; move(d); requestAnimationFrame(() => el.focus()); } }}><svg viewBox="0 0 8 14" width="8" height="14" aria-hidden="true">{[1, 6, 11].flatMap((y) => [0, 5].map((x) => <rect key={`${x}${y}`} x={x} y={y} width="2" height="2" fill="currentColor" />))}</svg></button>
      <button type="button" className="ad-sec-open" onClick={open}><Glyph kind={b.type} /><span><span>{kind.name}</span>{line && <span>{line}</span>}</span></button>
      <button type="button" className="ad-eye" role="switch" aria-checked={b.on} aria-label={`Show ${kind.name} on the page`} title={b.on ? "Hide" : "Show"} onClick={show}><svg viewBox="0 0 20 14" width="20" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M1 7c4-7.5 14-7.5 18 0-4 7.5-14 7.5-18 0z" /><circle cx="10" cy="7" r="2.6" />{!b.on && <path d="M3 13L17 1" />}</svg></button>
    </Reorder.Item>
  );
}

function SectionEditor({ b, at, of, go, set, move, copy, drop }: { b: Block; at: number; of: number; go: (s: string) => void; set: (b: Block, tag?: string) => void; move: (d: number) => void; copy: () => void; drop: () => void }) {
  const kind = KINDS[b.type], [tab, setTab] = useState<"v" | "look">("v"), look = kind.whole ? some(LOOK_FIELDS, ["show", "anchor"]) : LOOK_FIELDS;
  return (
    <>
      <Head title={kind.name} back={() => go("")}><div className="ad-tabs" role="tablist">{([["v", "Content"], ["look", "Look"]] as const).map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}</div></Head>
      <div className="ad-body" key={tab}>
        {!b.on && <p className="ad-note">Hidden from the page. <button type="button" className="link" onClick={() => set({ ...b, on: true })}>Show it</button></p>}
        {tab === "v" ? <Form fields={kind.fields} v={b.v} onChange={(v: Values, tag) => set({ ...b, v }, tag)} /> : <Form fields={look} v={b.look} onChange={(v, tag) => set({ ...b, look: v as Look }, tag)} />}
        <div className="ad-group"><h2>This section</h2><div className="ad-acts">
          <button type="button" className="link" disabled={at === 0} onClick={() => move(-1)}>Move up</button>
          <button type="button" className="link" disabled={at === of - 1} onClick={() => move(1)}>Move down</button>
          {b.on && <button type="button" className="link" onClick={() => set({ ...b, on: false })}>Hide</button>}
          <button type="button" className="link" onClick={copy}>Copy</button>
          <button type="button" className="link" onClick={drop}>Remove</button>
        </div>{of < MOST_BLOCKS && <button type="button" className="ad-add" onClick={() => go(`add:${b.id}`)}>Add a section below</button>}</div>
      </div>
    </>
  );
}

function AddSection({ back, onAdd }: { back: () => void; onAdd: (kind: string) => void }) {
  return (
    <>
      <Head title="Add a section" back={back} />
      <div className="ad-body">
        {(["Build your own", "From the shop"] as const).map((g) => (
          <div className="ad-group" key={g}><h2>{g}</h2><ul className="ad-kinds">{Object.entries(KINDS).filter(([, k]) => k.group === g && !k.built).map(([id, k]) => <li key={id}><button type="button" onClick={() => onAdd(id)}><Glyph kind={id} /><span><span>{k.name}</span><span>{k.tip}</span></span></button></li>)}</ul></div>
        ))}
      </div>
    </>
  );
}
/** Search engines cut long texts too, after a whole word. */
const short = (t: string, max: number) => (t.length <= max ? t : `${t.slice(0, max).replace(/[\s,.;:]*\s\S*$/, "")}…`);
/** About what a search engine shows. */
function Found({ p, path }: { p: PageDoc; path: string }) {
  return <div className="ad-found"><p>{location.host}{path === "/" ? "" : path}</p><p>{short(sayPlain(p.title || p.name), 62)}</p><p>{short(sayPlain(p.text), 158) || "Add a description below."}</p></div>;
}
