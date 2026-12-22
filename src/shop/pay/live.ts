/*
 * ============================================================================
 *  COMPLETE THIS FILE FOR YOUR PAYMENT COMPANY
 * ============================================================================
 *  Its server half is src/server/pay/live.server.ts.
 *
 *  - Load the company's script here, inside mount(), never in the page head.
 *  - Put its own wallet button in `wallet` and its hosted card fields in `card`.
 *    Card numbers must only ever be typed into fields the company serves.
 *  - Style the hosted fields with the values in LOOK, so nobody sees a seam.
 *  - Add its domains to CSP_PAYMENT in server.mjs.
 */
import type { PaymentBrowser } from "./types";

export const LOOK = { background: "#17171a", color: "#fcfcfc", muted: "#a3a3a8", focus: "#eafa42", error: "#fca272", fontSize: "16px", fontFamily: "Geist Variable, sans-serif" };
export const live: PaymentBrowser = { mount: async () => { throw new Error("src/shop/pay/live.ts is not complete"); } };
