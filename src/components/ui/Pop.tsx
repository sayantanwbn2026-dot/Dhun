import { useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { w } from "@/content/say";

/**
 * A panel over the page: a sheet from the bottom on a phone, which a thumb can
 * throw back down, and a box where there is room. Escape, the cross and a press
 * beside it close it, and the keyboard goes back to where it was.
 */
export function Pop({ className, title, onClose, children }: { className: string; title: ReactNode; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), drag = useRef<{ y: number; at: number } | null>(null), left = useRef(false);
  useLayoutEffect(() => { const el = box.current!; el.showModal(); return () => el.close(); }, []);
  // iPhone keyboards cover the page instead of resizing it, so the panel follows what is visible.
  useEffect(() => {
    const el = box.current!, vv = window.visualViewport, fit = () => { if (vv) el.style.setProperty("--seen", `${vv.height}px`); };
    fit(); vv?.addEventListener("resize", fit); return () => vv?.removeEventListener("resize", fit);
  }, []);
  const go = () => {
    if (left.current) return; left.current = true;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onClose();
    box.current!.style.translate = ""; box.current!.dataset.closing = ""; setTimeout(onClose, 200);
  };
  const up = (e: PointerEvent) => {
    const d = drag.current; drag.current = null; if (!d) return;
    const far = e.clientY - d.y;
    if (e.type === "pointerup" && (far > 100 || (far > 36 && far / (e.timeStamp - d.at) > 0.6))) go(); else box.current!.style.translate = "";
  };
  return (
    <dialog ref={box} className={`over-page ${className}`} aria-labelledby="pop-title" data-lenis-prevent="" onCancel={(e) => { e.preventDefault(); go(); }}
      onClick={(e) => { if (e.target === box.current) go(); }}>
      <section className="over-page-in">
        <header className="over-page-bar" onPointerMove={(e) => { if (drag.current) box.current!.style.translate = `0 ${Math.max(0, e.clientY - drag.current.y)}px`; }} onPointerUp={up} onPointerCancel={up}
          onPointerDown={(e) => { if (e.pointerType !== "mouse" && !(e.target as Element).closest("button, input") && matchMedia("(max-width: 767px)").matches) { drag.current = { y: e.clientY, at: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); } }}>
          {title}<button type="button" className="menu-btn over-page-x" data-close="" aria-label={w("Close")} onClick={go}><i /><i /></button>
        </header>
        {children}
      </section>
    </dialog>
  );
}
