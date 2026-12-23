import { useEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";

const DIGITS = "0123456789".split("");

/** Price that rolls like a tape counter. Screen readers get plain text. */
export function Odometer({ value, className = "" }: { value: string; className?: string }) {
  const reduced = useReducedMotion();
  const chars = value.split("");
  return (
    <span className={`odo-wrap ${className}`}>
      <span className="sr-only">{value}</span>
      <span className="odo" aria-hidden="true">
        {chars.map((ch, i) => {
          const key = chars.length - i; // keep columns stable from the right
          const digit = DIGITS.indexOf(ch);
          if (digit < 0) return <span key={`${key}${ch}`} className={`odo-fixed sunrise${ch === "." ? " odo-dot" : ""}`}>{ch}</span>;
          return (
            <span key={key} className="odo-col">
              <motion.span className="odo-strip" initial={false} animate={{ y: `-${digit * 10}%` }}
                transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 130, damping: 20, delay: i * 0.035 }}>
                {DIGITS.map((d) => <span key={d} className="sunrise">{d}</span>)}
              </motion.span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

/** Small values that swap by sliding up, used in the order ticket. */
export function Swap({ children }: { children: string }) {
  // The first value is simply there. It only slides when it changes.
  const reduced = useReducedMotion(), changed = useRef(false);
  useEffect(() => { changed.current = true; }, []);
  return (
    <span className="swap">
      <motion.span key={children} initial={reduced || !changed.current ? false : { y: "100%" }} animate={{ y: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
        {children}
      </motion.span>
    </span>
  );
}
