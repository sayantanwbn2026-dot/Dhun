/*
 * ============================================================================
 *  COMPLETE THIS FILE FOR YOUR PAYMENT COMPANY
 * ============================================================================
 *  Its browser half is src/shop/pay/live.ts. Nothing else needs to change.
 *
 *  Keys come from the environment: PAYMENT_SECRET_KEY, PAYMENT_WEBHOOK_SECRET.
 *  Pass `key` as the idempotency key wherever one is given. The same key must
 *  always return the same payment, or a double tap could charge twice.
 *  Every call is already cut off after 8 seconds by the code that uses it.
 *  Then set LIVE_READY to true below. Until then the shop stays closed.
 */
import type { PaymentServer } from "./types";

export const LIVE_READY = false;

const todo = (): never => { throw new Error("src/server/pay/live.server.ts is not complete"); };
export const live: PaymentServer = {
  createPayment: async (_order, _key, _opts) => todo(),
  verifyWebhook: async (_request) => todo(),
  getStatus: async (_paymentId) => todo(),
  cancel: async (_paymentId) => todo(),
  refund: async (_paymentId, _amount, _key) => todo(),
};
