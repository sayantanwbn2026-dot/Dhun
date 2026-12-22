import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CONFIG } from "@/config";
import { Frame } from "@/components/ui/Frame";
import { INDIA, PRICES_CHECKED, money, usd } from "@/lib/pricing";

const ITEMS = [
  {
    q: "Is this allowed by Spotify?",
    a: "No, not under its terms. Spotify says a plan is for the country you live in, and that plans can't be resold. It can end a plan bought this way. We're an independent reseller and we'd rather you know that before you pay. If it happens to you, we refund the time you didn't get.",
  },
  {
    q: "What exactly am I buying?",
    a: "Spotify's one-person plan from India, called Premium Standard there. You get music without ads, downloads for offline listening and audio up to about 320 kbps, on one account. It isn't Duo, Family or Platinum.",
  },
  {
    q: "Why does it cost less?",
    a: `Spotify sets a different price in each country. In India the plan is ${money(INDIA.monthly, "INR")} a month, about ${usd(INDIA.usd)}. We buy at that level and add our margin. In most countries the total is still well under the local price.`,
  },
  {
    q: "Will I be charged again?",
    a: "No. You pay once for 1, 3 or 12 months. When the term ends, it ends. To carry on, you buy another.",
  },
  {
    q: "Which currency do you charge in?",
    a: `US dollars. The amounts in your own currency are estimates using the exchange rate on ${PRICES_CHECKED}, and your bank may use a slightly different one.`,
  },
  ...(CONFIG.supportEmail ? [{ q: "How do I reach you?", a: `Write to ${CONFIG.supportEmail}.` }] : []),
];

export function Questions() {
  const [open, setOpen] = useState(0);
  const reduced = useReducedMotion();
  return (
    <Frame id="questions" label="Questions" rules="2" className="questions">
      <div className="cols">
        <div className="ab questions-side"><h2 className="head">Straight answers</h2></div>
        <div className="cd">
          {ITEMS.map((it, i) => (
            <div key={it.q} className="track" data-open={open === i || undefined}>
              <h3>
                <button type="button" aria-expanded={open === i} aria-controls={`a${i}`} id={`q${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
                  <span className="track-tri" aria-hidden="true" />{it.q}
                </button>
              </h3>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div id={`a${i}`} role="region" aria-labelledby={`q${i}`} className="track-a"
                    initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }}
                    transition={reduced ? { duration: 0 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
                    <p>{it.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}
