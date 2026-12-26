import { useRef } from "react";
import { CONFIG } from "@/config";
import { Frame } from "@/components/ui/Frame";
import { useProgress } from "@/components/ui/useProgress";
import { useHeading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";
import { useShop } from "@/lib/shop";
import { useLastDay } from "@/lib/term";

/** The email that brings the plan, in the words the shop really sends (mail.server.ts), coming out of its envelope. */
export function Letter({ v }: { v: Values }) {
  const H = useHeading(), say = useSay(), { quote: q } = useShop(), last = useLastDay(q.plan.months), box = useRef<HTMLDivElement>(null);
  useProgress(box, { mode: "hold" });
  return (
    <Frame label={say(v.title)} rules="2" className="post">
      <div className="post-in">
        <div className="post-say"><H className="head">{say(v.title)}</H>{v.text && <p className="lead">{say(v.text)}</p>}</div>
        <div ref={box} className="scene post-well">
          <div className="post-back" aria-hidden="true"><i className="post-fold" /></div>
          <figure className="post-letter" aria-label={say(v.sample)}>
            <figcaption className="post-top quiet"><span>{w("From {brand}", { brand: CONFIG.brand })}</span><span>{say(v.sample)}</span></figcaption>
            <p className="post-subject">{w("Order {id}: ready to switch on", { id: "7KQ2MX4RTB" })}</p>
            <p className="post-name">{CONFIG.brand}</p>
            <p>{w("Your {plan} plan is ready.", { plan: q.plan.adj })}</p>
            <p data-wait={!last || undefined}>{w("It ends on {date}.", { date: last ?? "…" })}</p>
            <p className="post-press">{w("Open your order")}</p>
            <p className="quiet">{w("We never ask for your Spotify password. If someone does, it isn't us.")}</p>
            <p className="quiet">{w("{brand} is an independent reseller. Not affiliated with Spotify.", { brand: CONFIG.brand })}</p>
          </figure>
          <div className="post-front" data-hold aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0 50 56 0 100z" fill="var(--yellow)" /><path d="M100 0 50 56 100 100z" fill="var(--yellow)" /><path d="M0 100 47 50Q50 47 53 50L100 100z" fill="#e6ee4e" /></svg>
            <i className="post-fold" />
          </div>
        </div>
      </div>
    </Frame>
  );
}
