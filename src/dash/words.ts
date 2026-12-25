import type { Status } from "@/server/orders.server";

/** Where an order is, in the shop's own words. */
export const STATUS: Record<Status, string> = { pending: "Not paid yet", failed: "Payment failed", expired: "Not paid", paid: "Needs their Spotify email", preparing: "To deliver", delivered: "Delivered", refunded: "Refunded", disputed: "Disputed" };
