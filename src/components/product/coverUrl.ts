import { useEffect, useState } from "react";
import type { PlanId } from "@/config";

const made = new Map<PlanId, Promise<string>>();
/** The sleeve of a plan as a picture, for places that show it many times. Drawn once, in the browser. */
export function useCoverUrl(plan: PlanId) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let here = true;
    if (!made.has(plan)) made.set(plan, import("./Cover").then(({ press }) => press(plan)));
    void made.get(plan)!.then((u) => here && setUrl(u));
    return () => { here = false; };
  }, [plan]);
  return url;
}
