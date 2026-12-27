import type { Coin } from "./coins";
import { units } from "./coins";

/*
 * Wallets that live in the browser (MetaMask, Rabby, Coinbase Wallet and others, and the browsers inside wallet apps).
 * They announce themselves (EIP-6963), so there is nothing to load and nobody to sign up with. We ask for one payment
 * with everything filled in. The wallet shows it, and only the buyer can approve it.
 */
type Ask = { request(a: { method: string; params?: unknown[] }): Promise<unknown> };
export type Wallet = { name: string; ask: Ask };
/** Networks a wallet may not know yet. */
const ADD: Record<number, object> = { 8453: { chainId: "0x2105", chainName: "Base", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://mainnet.base.org"], blockExplorerUrls: ["https://basescan.org"] } };

/** Calls back whenever another wallet turns up. */
export function findWallets(found: (all: Wallet[]) => void) {
  const all = new Map<string, Wallet>(), tell = () => found([...all.values()].slice(0, 3));
  const heard = (e: Event) => { const d = (e as CustomEvent).detail; if (typeof d?.info?.name !== "string" || !d.provider?.request) return; all.set(String(d.info.rdns ?? d.info.uuid), { name: d.info.name.slice(0, 30), ask: d.provider }); tell(); };
  addEventListener("eip6963:announceProvider", heard);
  dispatchEvent(new Event("eip6963:requestProvider"));
  // Older wallets, and the browsers inside wallet apps, only leave this behind.
  const late = setTimeout(() => { const old = (window as unknown as { ethereum?: Ask & { isMetaMask?: boolean } }).ethereum; if (!all.size && old?.request) { all.set("old", { name: "", ask: old }); tell(); } }, 400);
  return () => { clearTimeout(late); removeEventListener("eip6963:announceProvider", heard); };
}

/** What a wallet signs to send `amount` to `to`: the coin itself, or a call to the coin's own contract. */
export function payment(c: Coin, from: string, to: string, amount: string) {
  if (!c.evm || !c.address.test(to) || !c.address.test(from)) throw new Error("wrong address");
  const n = units(amount, c.decimals).toString(16);
  if (!c.evm.token) return { from, to, value: `0x${n}` };
  return { from, to: c.evm.token, value: "0x0", data: `0xa9059cbb${to.slice(2).toLowerCase().padStart(64, "0")}${n.padStart(64, "0")}` };
}
export type Sent = "sent" | "closed" | "funds" | "failed";
export async function payFrom(w: Wallet, c: Coin, to: string, amount: string): Promise<Sent> {
  const id = `0x${c.evm!.chain.toString(16)}`, code = (e: unknown) => Number((e as { code?: unknown })?.code);
  try {
    const [from] = (await w.ask.request({ method: "eth_requestAccounts" })) as string[];
    if (((await w.ask.request({ method: "eth_chainId" })) as string)?.toLowerCase() !== id) {
      try { await w.ask.request({ method: "wallet_switchEthereumChain", params: [{ chainId: id }] }); } catch (e) {
        if (code(e) !== 4902 || !ADD[c.evm!.chain]) throw e;
        await w.ask.request({ method: "wallet_addEthereumChain", params: [ADD[c.evm!.chain]] });
      }
      // Some wallets say yes and stay where they were. The same address on another network would lose the money.
      if (((await w.ask.request({ method: "eth_chainId" })) as string)?.toLowerCase() !== id) return "failed";
    }
    await w.ask.request({ method: "eth_sendTransaction", params: [payment(c, from, to, amount)] });
    return "sent";
  } catch (e) { return code(e) === 4001 ? "closed" : /insufficient|exceeds balance/i.test(String((e as Error)?.message)) ? "funds" : "failed"; }
}
