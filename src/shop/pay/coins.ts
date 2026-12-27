/*
 * THE COINS AT CHECKOUT
 * Few on purpose, the usual first choice on top. Add one here and in CODES (src/server/pay/crypto.server.ts).
 * The network is always said out loud: sending on the wrong one is how people lose money.
 */
export type CoinId = "usdc" | "usdt" | "btc" | "eth" | "sol";
export type Coin = {
  id: CoinId; name: string; code: string; net: string; decimals: number;
  /** What an address on this network looks like. */
  address: RegExp;
  /** Networks a wallet in the browser can pay on: its number, and the coin's own contract unless it's the network's own coin. */
  evm?: { chain: number; token?: string };
};
const EVM = /^0x[0-9a-fA-F]{40}$/;
export const COINS: Coin[] = [
  { id: "usdc", name: "USDC", code: "USDC", net: "Base", decimals: 6, address: EVM, evm: { chain: 8453, token: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" } },
  { id: "usdt", name: "USDT", code: "USDT", net: "Tron", decimals: 6, address: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ },
  { id: "btc", name: "Bitcoin", code: "BTC", net: "Bitcoin", decimals: 8, address: /^(bc1[02-9ac-hj-np-z]{11,87}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/ },
  { id: "eth", name: "Ethereum", code: "ETH", net: "Ethereum", decimals: 18, address: EVM, evm: { chain: 1 } },
  { id: "sol", name: "Solana", code: "SOL", net: "Solana", decimals: 9, address: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/ },
];
export const COIN_IDS = ["usdc", "usdt", "btc", "eth", "sol"] as const;
export const coinOf = (id: string) => COINS.find((c) => c.id === id) ?? COINS[0];

/** Everything a buyer needs to pay, and how far it got. */
export type Chain = {
  coin: CoinId; amount: string; address: string; /** Until when the amount holds, in milliseconds. */ until: number; /** The same, from now on. Added to every answer. */ left?: number;
  /** seen: on its way, not certain yet. short: less than the amount arrived. */
  state?: "seen" | "short"; /** How much arrived, when it wasn't enough. */ got?: string;
  /** Only in a practice shop: the key to the pretend network. There is no real address then. */
  sample?: string;
};

/** "0.0123" in the coin's smallest unit, without rounding. */
export function units(amount: string, decimals: number): bigint {
  const [whole, part = ""] = amount.split(".");
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(part) || part.length > decimals) throw new Error("not an amount");
  return BigInt(whole + part.padEnd(decimals, "0"));
}
/**
 * A link that opens a wallet with the address and the amount filled in (BIP-21, ERC-681, Solana Pay). Null when wallets
 * don't agree on one: many read a link for a token wrongly, and then the amount or the coin would be wrong too.
 */
export function walletLink(c: Coin, address: string, amount: string): string | null {
  if (c.id === "btc") return `bitcoin:${address}?amount=${amount}`;
  if (c.id === "sol") return `solana:${address}?amount=${amount}`;
  if (c.id === "eth") return `ethereum:${address}@1?value=${units(amount, c.decimals)}`;
  return null;
}
/** What the QR code says. The plain address is what every wallet can read. */
export const qrText = (c: Coin, address: string, amount: string) => (c.id === "btc" || c.id === "sol" ? walletLink(c, address, amount)! : address);
