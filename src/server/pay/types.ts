import type { Chain, CoinId } from "@/shop/pay/coins";

/** short: crypto only, less than the amount arrived. */
export type PaymentState = "open" | "processing" | "short" | "succeeded" | "failed" | "refunded";
export type PaymentStatus = { state: PaymentState; amount: number; currency: string; reason?: string; label?: string; /** How much of the coin arrived, when it was too little. */ got?: string };
export type ProviderEvent = {
  id: string;
  /** seen and short: crypto on its way, or too little of it. noted: nothing to do. */
  type: "succeeded" | "failed" | "refunded" | "disputed" | "seen" | "short" | "noted";
  paymentId: string;
  /** The order's number, when the company sends it back. */
  ref?: string;
  got?: string;
  /** For a refund: how much went back. */
  amount: number;
  currency: string;
  /** funds, bank_failed, bank_closed, expired, declined */
  reason?: string;
  /** "card 4242", "Google Pay" or "crypto, USDC". Never more of the card than its last four digits. */
  label?: string;
};
export type PayOrder = { publicId: string; amount: number; currency: string; email: string };

/** The server half of a payment company. The browser half is in src/shop/pay. */
export interface PaymentServer {
  /** Null when this coin can't be used for this amount. */
  createPayment(order: PayOrder, key: string, opts: { challenge: boolean; coin?: CoinId }): Promise<{ paymentId: string; clientToken: string; chain?: Chain } | null>;
  /** Checks the signature on the raw body. Throws when it does not match. */
  verifyWebhook(request: Request): Promise<ProviderEvent>;
  getStatus(paymentId: string): Promise<PaymentStatus>;
  /** Makes an unfinished payment impossible to complete. */
  cancel(paymentId: string): Promise<void>;
  refund(paymentId: string, amount: number, key: string): Promise<void>;
}
