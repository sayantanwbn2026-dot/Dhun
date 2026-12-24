import { Frame } from "@/components/ui/Frame";
import { useHeading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";

/** The two ways to buy, side by side. */
export function Crossfade({ v }: { v: Values }) {
  const H = useHeading();
  const say = useSay();
  return (
    <Frame label={say(v.title)} rules="2" className="fade">
      <div className="cols fade-top">
        <H className="head ab">{say(v.title)}</H>
        <p className="lead cd">{say(v.text)}</p>
      </div>
      <div className="fade-table ruled" role="table" aria-label={`${say(v.them)}, ${say(v.us)}`}>
        <div className="cols fade-row fade-heads" role="row">
          <span className="a" role="columnheader"><span className="sr-only">{w("Topic")}</span></span>
          <span className="b them title" role="columnheader">{say(v.them)}</span>
          <span className="cd us title" role="columnheader">{say(v.us)}</span>
        </div>
        {v.rows.map((r: { q: string; them: string; us: string }, i: number) => (
          <div key={i} className="cols fade-row" role="row">
            <span className="a quiet" role="rowheader">{say(r.q)}</span>
            <span className="b them" role="cell">{say(r.them)}</span>
            <span className="cd us" role="cell">{say(r.us)}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
}
