/* What this browser remembers for Side B between visits. */
export const store = {
  get(k: string) { try { return localStorage.getItem(`sideb.${k}`); } catch { return null; } },
  set(k: string, v: string) { try { if (v) localStorage.setItem(`sideb.${k}`, v); else localStorage.removeItem(`sideb.${k}`); } catch { /* this visit only */ } },
};
