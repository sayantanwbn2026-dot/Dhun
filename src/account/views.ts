/** The parts of an account. The menu in the corner and the account page both list these. */
export const VIEWS = [
  { id: "home", label: "Dashboard" },
  { id: "orders", label: "Orders" },
  { id: "beats", label: "Beats" },
  { id: "settings", label: "Settings" },
] as const;
export type View = (typeof VIEWS)[number]["id"];
