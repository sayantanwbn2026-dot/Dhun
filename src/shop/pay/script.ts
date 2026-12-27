/** What the pretend company should do next. Set by the menu that only test mode shows. */
export const HOWS = { success: "Succeed", decline: "Decline", funds: "Not enough funds", bank: "Ask for a bank check", slow: "Answer slowly", lost: "Lose the answer", late: "Late webhook", twice: "Webhook twice", nowallet: "No wallet on this device", short: "Crypto: send too little" } as const;
export type How = keyof typeof HOWS;
export const script = { how: "success" as How };
