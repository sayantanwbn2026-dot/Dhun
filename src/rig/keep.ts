/* What this browser remembers of the guitar page between visits. Nothing of it is sent anywhere. */
export const keep = {
  get(k: string): unknown { try { const v = localStorage.getItem(`rig.${k}`); return v === null ? null : JSON.parse(v); } catch { return null; } },
  set(k: string, v: unknown) { try { if (v === null) localStorage.removeItem(`rig.${k}`); else localStorage.setItem(`rig.${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
