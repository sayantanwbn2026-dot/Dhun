import { useLook } from "../look";
import { Rich } from "../rich";
import { useSay } from "../say";
import type { Values } from "../types";

/** Headings on the left, what each one means on the right. For rules, terms and anything read slowly. */
export function Clauses({ v }: { v: Values }) {
  const say = useSay(), look = useLook();
  return (
    <div className="doc" id={look.anchor || undefined}>
      {v.title && <h1 className="head">{say(v.title)}</h1>}
      {v.parts.map((p: { title: string; text: string }, i: number) => <section key={i}><h2 className="title">{say(p.title)}</h2><div><Rich text={say(p.text)} /></div></section>)}
    </div>
  );
}
