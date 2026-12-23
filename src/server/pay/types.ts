export type PaymentState = "open" | "processing" | "succeeded" | "failed" | "refunded";
export type PaymentStatus = { state: PaymentState; amount: number; currency: string; reason?: string; label?: string };
export type ProviderEvent = {
  id: string;
  type: "succeeded" | "failed" | "refunded" | "disputed";
  paymentId: string;
  /** For a refund: how much went back. */
  amount: number;
  currency: string;
  /** funds, bank_failed, bank_closed, expired, declined */
  reason?: string;
  /** "card 4242" or "Google Pay". Never more of the card than its last four digits. */
  label?: string;
};
export type PayOrder = { publicId: string; amount: number; currency: string; email: string };

/** The server half of a payment company. The browser half is in src/shop/pay. */
export interface PaymentServer {
  createPayment(order: PayOrder, key: string, opts: { challenge: boolean }): Promise<{ paymentId: string; clientToken: string }>;
  /** Checks the signature on the raw body. Throws when it does not match. */
  verifyWebhook(request: Request): Promise<ProviderEvent>;
  getStatus(paymentId: string): Promise<PaymentStatus>;
  /** Makes an unfinished payment impossible to complete. */
  cancel(paymentId: string): Promise<void>;
  refund(paymentId: string, amount: number, key: string): Promise<void>;
}
