import { k } from "@/content/say";
/** The parts of an account. The menu in the corner and the account page both list these. */
export const VIEWS = [
  { id: "home", label: k("Dashboard") },
  { id: "orders", label: k("Orders") },
  { id: "beats", label: k("Pieces") },
  { id: "settings", label: k("Settings") },
] as const;
export type View = (typeof VIEWS)[number]["id"];
