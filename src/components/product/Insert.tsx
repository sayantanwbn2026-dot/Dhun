import { Go } from "@/content/Go";
import { useLook } from "@/content/look";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";

type Row = { title: string; text: string };
/** The printed sheet inside the sleeve: what you get, and what you don't. */
export function Insert({ v }: { v: Values }) {
  const say = useSay(), look = useLook();
  const part = (title: string, rows: Row[], out?: true) => (
    <div className="insert-part" data-out={out}>
      <h2 className="head">{say(title)}</h2>
      <ul>{rows.map((r, i) => <li key={i}><h3 className="title">{say(r.title)}</h3><p>{say(r.text)}</p></li>)}</ul>
    </div>
  );
  return (
    <section className="insert" id={look.anchor || undefined} aria-label={say(v.inTitle)}>
      {v.inside.length > 0 && part(v.inTitle, v.inside)}
      {v.outside.length > 0 && part(v.outTitle, v.outside, true)}
      {v.end && <p className="insert-end title">{say(v.end)}{v.link && <> <Go className="link" to={v.to}>{say(v.link)}</Go></>}</p>}
    </section>
  );
}
