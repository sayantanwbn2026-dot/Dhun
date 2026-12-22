import { SHOP } from "@/config";
import type { PaymentBrowser } from "./types";
export const loadProvider = async (): Promise<PaymentBrowser> => (SHOP.provider === "live" ? (await import("./live")).live : (await import("./mock")).mock);
