import { useEffect, useRef, useState } from "react";
import { SMALL, mediaUrl, sizeOf, smallOf } from "@/content/Pic";
import { nameOf } from "./Dialogs";
import { Box, Sure } from "./parts";
import { addPicture, dropPicture, loadPictures, reason, say, usedIn, useAdmin, type Picture } from "./state";

const TYPES = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const thumb = (n: string) => mediaUrl((sizeOf(n)?.w ?? 0) > SMALL ? smallOf(n) : n);
const weight = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);
/** "sunset-over-delhi-k3f9a_1600x900.webp" reads "sunset over delhi". */
const called = (n: string) => n.replace(/-[a-z0-9]{5}_\d+x\d+\.\w+$/, "").replace(/-/g, " ");

/** Every picture that was ever added. `onPick` turns it into a place to choose one. */
export function Library({ onPick }: { onPick?: (name: string) => void }) {
  const { pictures } = useAdmin(), file = useRef<HTMLInputElement>(null), [busy, setBusy] = useState({ n: 0, of: 0 }), [bad, setBad] = useState(""), [over, setOver] = useState(false), [gone, setGone] = useState<Picture | null>(null), [find, setFind] = useState("");
  const load = (force = false) => { setBad(""); loadPictures(force).catch((e) => setBad(reason(e))); };
  useEffect(() => load(), []);
  const add = async (files: File[]) => {
    if (!files.length || busy.of) return;
    setBad(""); let last = "";
    for (const [i, f] of files.slice(0, 30).entries()) { setBusy({ n: i + 1, of: Math.min(30, files.length) }); try { last = await addPicture(f); } catch (e) { setBad(`${f.name}: ${reason(e)}`); break; } }
    setBusy({ n: 0, of: 0 });
    if (onPick && last && files.length === 1) onPick(last); else if (last) say(files.length === 1 ? "Picture added." : "Pictures added.");
  };
  const q = find.trim().toLowerCase(), list = pictures?.filter((p) => !q || called(p.name).includes(q));
  return (
    <div className="ad-lib" data-over={over || undefined} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); }}>
      <div className="ad-lib-bar">
        <button type="button" className="btn" disabled={!!busy.of} onClick={() => file.current!.click()}>{busy.of ? (busy.of > 1 ? `Adding ${busy.n} of ${busy.of}` : "Adding") : "Add pictures"}</button>
        <input ref={file} type="file" accept={TYPES} multiple hidden onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = ""; }} />
        {!!pictures && pictures.length > 12 && <div className="co-field ad-find"><label htmlFor="libq">Find a picture</label><input id="libq" type="search" value={find} onChange={(e) => setFind(e.target.value)} /></div>}
        <p className="ad-tip">Or drop files anywhere here. Large photos are made smaller for you.</p>
      </div>
      <p className="co-err" role="alert">{bad}{bad && !pictures && <> <button type="button" className="link" onClick={() => load(true)}>Try again</button></>}</p>
      {!pictures ? !bad && <p>Loading</p> : !list!.length ? <p className="ad-none">{q ? "No picture is called that." : "No pictures yet. Add your first one and it can be used on every page."}</p> : (
        <ul>{list!.map((p) => { const s = sizeOf(p.name); return (
          <li key={p.name}>
            {onPick ? <button type="button" className="ad-thumb" aria-label={`Use ${called(p.name)}`} onClick={() => onPick(p.name)}><img src={thumb(p.name)} alt="" loading="lazy" /></button> : <a className="ad-thumb" href={mediaUrl(p.name)} target="_blank" rel="noreferrer" aria-label={`Open ${called(p.name)}`}><img src={thumb(p.name)} alt="" loading="lazy" /></a>}
            <p>{called(p.name)}</p><p className="ad-tip">{s && `${s.w} by ${s.h}`}{p.size ? `, ${weight(p.size)}` : ""}</p>
            {!onPick && <button type="button" className="link" onClick={() => setGone(p)}>Delete</button>}
          </li>
        ); })}</ul>
      )}
      {gone && (() => { const used = [...new Set(usedIn(gone.name))].map(nameOf); return used.length
        ? <Box title="This picture is in use" onClose={() => setGone(null)}><p>It is on {used.join(", ")}. Take it off there and publish first, then delete it here.</p></Box>
        : <Sure title="Delete this picture?" text="It isn't used on any page. It can't be brought back." action="Delete the picture" onYes={() => dropPicture(gone.name)} onClose={() => setGone(null)} />; })()}
    </div>
  );
}
