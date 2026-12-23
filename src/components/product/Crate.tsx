import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CONFIG, PLAN_IDS, type PlanId } from "@/config";
import { useSay } from "@/content/say";
import type { Values } from "@/content/types";
import { usd } from "@/lib/pricing";
import { tick } from "@/lib/sound";
import { Pic } from "@/content/Pic";
import { Cover } from "./Cover";

/**
 * Three sleeves in a crate. The chosen one is pulled to the front with its
 * record showing. Click it to turn it over, flick it sideways for the next.
 */
export function Crate({ v, plan, onChange }: { v: Values; plan: PlanId; onChange: (p: PlanId) => void }) {
  const say = useSay();
  const reduced = !!useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const [peek, setPeek] = useState(false);
  const dragged = useRef(false);
  useEffect(() => setFlipped(false), [plan]);

  const at = PLAN_IDS.indexOf(plan);
  const step = (by: number) => {
    tick(1);
    onChange(PLAN_IDS[(at + by + PLAN_IDS.length) % PLAN_IDS.length]);
  };
  const turn = () => {
    tick(0.8);
    setFlipped((f) => !f);
  };
  const spring = reduced ? { duration: 0 } : { type: "spring" as const, stiffness: 170, damping: 22 };

  return (
    <div className="crate">
      <div className="crate-stack">
        {PLAN_IDS.map((id, i) => {
          const depth = (i - at + PLAN_IDS.length) % PLAN_IDS.length;
          const front = depth === 0;
          const over = front && flipped;
          return (
            <motion.div
              key={id}
              className={`sleeve sleeve-${id}`}
              data-front={front || undefined}
              initial={false}
              animate={{
                y: front ? (reduced ? "0%" : [null, "-44%", "0%"]) : `${depth * -7.5}%`,
                scale: 1 - depth * 0.07,
                zIndex: 3 - depth,
              }}
              transition={reduced ? { duration: 0 } : {
                y: front ? { duration: 0.75, times: [0, 0.42, 1], ease: [0.3, 0, 0.2, 1] } : spring,
                scale: spring,
                zIndex: { duration: 0, delay: front ? 0.3 : 0.28 },
              }}
              drag={front ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.35}
              onDragStart={() => (dragged.current = true)}
              onDragEnd={(_, info) => {
                if (Math.abs(info.offset.x) > 70) step(info.offset.x < 0 ? 1 : -1);
                setTimeout(() => (dragged.current = false));
              }}
              onClick={() => {
                if (dragged.current) return;
                if (front) turn();
                else {
                  tick(1);
                  onChange(id);
                }
              }}
              onPointerEnter={(e) => e.pointerType !== "touch" && setPeek(true)}
              onPointerLeave={() => setPeek(false)}
            >
              <motion.div className="disc" initial={false} transition={spring}
                animate={{ x: !front || over ? "0%" : peek ? "46%" : "31%", rotate: !front || over ? 0 : peek ? 150 : 60 }} />
              <motion.div className="sleeve-card" initial={false} animate={{ rotateY: over ? 180 : 0 }} transition={spring}>
                <div className="sleeve-face sleeve-front">
                  {v.pictures[id] ? <Pic className="cover-pic" src={v.pictures[id]} alt="" sizes="(max-width: 1023px) 80vw, 31vw" eager /> : <Cover plan={id} live={front && !reduced} />}
                  <div className="obi" aria-hidden="true">
                    <b>{CONFIG.plans[id].label}</b>
                    <span>{say(v.strip)}</span>
                    <b>{usd(CONFIG.plans[id].usd)}</b>
                  </div>
                </div>
                <div className="sleeve-face sleeve-back" aria-hidden={!over}>
                  <ol>{v.back.map((b: { text: string }, i: number) => <li key={i}>{say(b.text)}</li>)}</ol>
                  <p>{say(v.backNote)}</p>
                </div>
              </motion.div>
            </motion.div>
          );
        })}
      </div>
      <button type="button" className="crate-turn" aria-pressed={flipped} onClick={turn}>
        {say(flipped ? v.unturn : v.turn)}
      </button>
    </div>
  );
}
