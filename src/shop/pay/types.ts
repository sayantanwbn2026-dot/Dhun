/** The browser half of a payment company. The server half is in src/server/pay. */
export type PayResult =
  | { status: "succeeded" }
  | { status: "failed"; reason: string }
  /** The buyer closed the wallet. Nothing happened. */
  | { status: "closed" }
  /** Sent, but no clear answer. The server finds out. */
  | { status: "unknown" };
export type CardField = "number" | "expiry" | "code";
export type MountOptions = {
  wallet: HTMLElement;
  card: HTMLElement;
  /** Bank checks and wallet sheets open here, with the order still visible around them. */
  over: HTMLElement;
  total: () => string;
  /** The wallet confirmed and gave us an address. */
  onWallet: (w: { email: string; label: string }) => void;
  onWalletReady: (name: string | null) => void;
  onField: (field: CardField, problem: string | null) => void;
  onBank: (showing: boolean) => void;
};
export type MountedFields = {
  /** The first card field that needs attention, or null. */
  check(): { field: CardField; problem: string } | null;
  focus(field: CardField): void;
  confirm(clientToken: string, label: string | null): Promise<PayResult>;
  destroy(): void;
};
export interface PaymentBrowser { mount(o: MountOptions): Promise<MountedFields> }
