import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type PointerEvent } from "react";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { director } from "@/components/hero/director";
import { hushTune } from "@/lib/tune";
import { shopUi, startClock } from "./ui";

type Panel = ComponentType<{ onClose: () => void }>;

/** Opens the checkout over whatever page is showing. The page underneath never moves. */
export function CheckoutHost() {
  const want = useRouterState({ select: (s) => !!s.location.state.checkout && s.location.pathname !== "/checkout" });
  const [Panel, setPanel] = useState<Panel | null>(null), [shown, setShown] = useState(false), [closing, setClosing] = useState(false);
  const router = useRouter(), navigate = useNavigate();

  useEffect(() => {
    const load = () => void import("./Checkout").then((m) => { setPanel(() => m.Checkout); shopUi.set({ ready: true }); });
    if ("requestIdleCallback" in window) { const id = requestIdleCallback(load, { timeout: 2500 }); return () => cancelIdleCallback(id); }
    const id = setTimeout(load, 600); return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (want && Panel) { setClosing(false); setShown(true); return; }
    if (want || !shown) return;
    // Back was pressed while a payment is being confirmed. Stay until there is an answer.
    if (shopUi.locked) { void navigate({ to: ".", search: (p) => p, state: (s) => ({ ...s, checkout: true }), resetScroll: false }); return; }
    setClosing(true);
    const id = setTimeout(() => setShown(false), matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 240);
    return () => clearTimeout(id);
  }, [want, Panel, shown, navigate]);

  const close = useCallback(() => { if (!shopUi.locked) router.history.back(); }, [router]);
  return shown && Panel ? <Sheet closing={closing} onClose={close}><Panel onClose={close} /></Sheet> : null;
}

function Sheet({ closing, onClose, children }: { closing: boolean; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null), drag = useRef<{ y: number; at: number } | null>(null);
  // Closed while it is still on the page, so the browser hands the keyboard back to the button that opened it.
  useLayoutEffect(() => { const el = box.current!; return () => el.close(); }, []);
  useEffect(() => {
    const el = box.current!, vv = window.visualViewport, root = document.documentElement;
    root.style.setProperty("--bar-w", `${window.innerWidth - root.clientWidth}px`);
    el.showModal();
    el.querySelector<HTMLElement>(".co-plans :checked")?.focus({ preventScroll: true });
    director.still = true; startClock(); hushTune(true);
    (window as unknown as { sb?: { fadeOut(s: number): void } }).sb?.fadeOut(0.4);
    // iPhone keyboards cover the page instead of resizing it, so the sheet follows what is visible.
    const fit = () => { if (vv) { el.style.setProperty("--seen", `${vv.height}px`); el.style.setProperty("--from", `${vv.offsetTop}px`); } };
    fit(); vv?.addEventListener("resize", fit); vv?.addEventListener("scroll", fit);
    return () => { vv?.removeEventListener("resize", fit); vv?.removeEventListener("scroll", fit); director.still = false; hushTune(false); };
  }, []);
  const down = (e: PointerEvent) => { if (e.pointerType !== "mouse" && (e.target as Element).closest(".co-bar") && !(e.target as Element).closest("button")) drag.current = { y: e.clientY, at: e.timeStamp }; };
  const move = (e: PointerEvent) => { if (drag.current) box.current!.style.translate = `0 ${Math.max(0, e.clientY - drag.current.y)}px`; };
  const up = (e: PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d) return;
    const far = e.clientY - d.y;
    if (e.type === "pointerup" && (far > 120 || (far > 40 && far / (e.timeStamp - d.at) > 0.6))) onClose(); else box.current!.style.translate = "";
  };
  return (
    <dialog ref={box} className="co-sheet" aria-labelledby="co-title" data-closing={closing || undefined} data-lenis-prevent=""
      onCancel={(e) => { e.preventDefault(); onClose(); }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClick={(e) => { if (e.target === box.current && e.clientX < box.current.getBoundingClientRect().left) onClose(); }}>
      {children}
    </dialog>
  );
}
