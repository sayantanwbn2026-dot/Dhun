import { useState } from "react";
import { Frame } from "@/components/ui/Frame";
import { useScrub } from "@/components/ui/useScrub";

const ROWS = [
  { q: "Who sells it", them: "One of many independent sellers. You pick from a list.", us: "We do. One shop, and the same name on every order." },
  { q: "The price", them: "Each seller sets their own, so it depends on the listing.", us: "One price per plan, the same for everyone." },
  { q: "What's in it", them: "Whatever the listing says. Check it closely.", us: "Premium Standard from India: one account, no ads in music, offline downloads." },
  { q: "If something breaks", them: "You open a dispute and the site reviews both sides.", us: "You tell us. We sold it, so we refund the unused time." },
];

/** DJ crossfader: slide it to bring either side of the comparison forward. */
export function Crossfade() {
  const [mix, setMix] = useState(80);
  const scrub = useScrub((f) => setMix(Math.round(f * 100)));
  return (
    <Frame label="Shop or marketplace" rules="" className="fade">
      <div className="cols fade-top">
        <h2 className="head ab">A shop, not a marketplace</h2>
        <p className="lead cd">Eldorado, G2G and PlayerAuctions connect you with sellers. That works for many things. Here is what changes when you buy from the shop itself.</p>
      </div>
      <div className="fade-table ruled" style={{ "--mix": mix / 100 } as React.CSSProperties} role="table" aria-label="Marketplaces compared with Dhun">
        <div className="cols fade-row fade-heads" role="row">
          <span className="a" role="columnheader"><span className="sr-only">Topic</span></span>
          <span className="b them title" role="columnheader">Marketplace</span>
          <span className="cd us title" role="columnheader">Dhun</span>
        </div>
        {ROWS.map((r) => (
          <div key={r.q} className="cols fade-row" role="row">
            <span className="a quiet" role="rowheader">{r.q}</span>
            <span className="b them" role="cell">{r.them}</span>
            <span className="cd us" role="cell">{r.us}</span>
          </div>
        ))}
      </div>
      <div className="cols">
        <div className="bc fader" {...scrub} style={{ "--mix": mix / 100 } as React.CSSProperties}>
          <span className="fader-track" aria-hidden="true" />
          <span className="fader-cap" aria-hidden="true" />
          <input type="range" min={0} max={100} step={5} value={mix} onChange={(e) => setMix(Number(e.target.value))}
            aria-label="Highlight marketplace or Dhun" aria-valuetext={mix < 40 ? "Marketplace" : mix > 60 ? "Dhun" : "Both"} />
        </div>
      </div>
    </Frame>
  );
}
