import { Frame } from "@/components/ui/Frame";
import { Go } from "@/content/Go";
import { useHeading } from "@/content/look";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";

type Row = { title: string; text: string };
/** The printed sheet inside the sleeve: what you get, and what you don't. */
export function Insert({ v }: { v: Values }) {
  const H = useHeading(), say = useSay();
  const part = (T: "h1" | "h2", title: string, rows: Row[], out?: true) => { const S = T === "h1" ? "h2" : "h3"; return (
    <div className="insert-part" data-out={out}>
      <T className="head">{say(title)}</T>
      <ul>{rows.map((r, i) => <li key={i}><S className="title">{say(r.title)}</S><p>{say(r.text)}</p></li>)}</ul>
    </div>
  ); };
  return (
    <Frame className="insert" rules="2" label={say(v.inTitle)}>
      {v.inside.length > 0 && part(H, v.inTitle, v.inside)}
      {v.outside.length > 0 && part(v.inside.length ? "h2" : H, v.outTitle, v.outside, true)}
      {v.end && <p className="insert-end title">{say(v.end)}{v.link && <> <Go className="link" to={v.to}>{say(v.link)}</Go></>}</p>}
    </Frame>
  );
}
