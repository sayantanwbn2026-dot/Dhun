import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Frame } from "@/components/ui/Frame";
import { Rich } from "@/content/rich";
import { useHeading, useSubheading } from "@/content/look";
import { useSay, w } from "@/content/say";
import type { Values } from "@/content/types";

export function Questions({ v }: { v: Values }) {
  const H = useHeading(), S = useSubheading();
  const [open, setOpen] = useState(v.first ? 0 : -1), say = useSay(), id = useId();
  const reduced = useReducedMotion();
  return (
    <Frame label={say(v.title) || w("Questions")} rules="2" className="questions">
      <div className="cols">
        <div className="ab questions-side"><H className="head">{say(v.title)}</H></div>
        <div className="cd">
          {v.items.map((it: { q: string; a: string }, i: number) => (
            <div key={i} className="track" data-open={open === i || undefined}>
              <S>
                <button type="button" aria-expanded={open === i} aria-controls={`${id}a${i}`} id={`${id}q${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
                  <span className="track-tri" aria-hidden="true" />{say(it.q)}
                </button>
              </S>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div id={`${id}a${i}`} role="region" aria-labelledby={`${id}q${i}`} className="track-a"
                    initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }}
                    transition={reduced ? { duration: 0 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
                    <Rich text={say(it.a)} />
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
