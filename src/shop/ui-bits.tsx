import type { CoinId } from "./pay/coins";

export const Working = () => <span className="co-working" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</span>;
const MARKS: Record<CoinId, string> = {
  usdc: "M15.6 8.7c-.6-1.3-1.9-2-3.6-2-2 0-3.5 1-3.5 2.6 0 3.7 7.2 1.9 7.2 5.6 0 1.6-1.6 2.6-3.7 2.6-1.9 0-3.3-.8-3.8-2.2M12 4.4v15.2",
  usdt: "M6.5 6h11M12 6v13.5M6.3 11.3c1.2 1.7 10.2 1.7 11.4 0",
  btc: "M8 6.2h5.3a2.85 2.85 0 0 1 0 5.7H8zM8 11.9h6a2.95 2.95 0 0 1 0 5.9H8zM10.2 4v2.2M13.2 4v2.2M10.2 17.8V20M13.2 17.8V20",
  eth: "M12 3.6 6.6 12.3 12 15.5l5.4-3.2zM6.8 15.2 12 20.4l5.2-5.2",
  sol: "M8.2 6.4H18l-2.4 2.5H5.8zM5.8 10.8h9.8l2.4 2.5H8.2zM8.2 15.2H18l-2.4 2.5H5.8z",
};
export const CoinMark = ({ id }: { id: CoinId }) => <svg className="co-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={MARKS[id]} /></svg>;
