import { Frame } from "@/components/ui/Frame";
import { useHeading, useSubheading } from "../look";
import { Rich } from "../rich";
import { useSay } from "../say";
import type { Values } from "../types";

/** Headings on the left, what each one means on the right. For rules, terms and anything read slowly. */
export function Clauses({ v }: { v: Values }) {
  const H = useHeading(), P = useSubheading(), say = useSay();
  return (
    <Frame label={say(v.title) || "Terms"} rules="2" className="doc">
      {v.title && <H className="head">{say(v.title)}</H>}
      {v.parts.map((p: { title: string; text: string }, i: number) => <section key={i}><P className="title">{say(p.title)}</P><div><Rich text={say(p.text)} /></div></section>)}
    </Frame>
  );
}
