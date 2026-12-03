import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import { createPublicClient, custom, http, type PublicClient } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { USDT } from "./constants";

const CHAINSTACK = "https://gateway.usebuy.ai/chainstack/celo";
const FORNO = "https://forno.celo.org";

export type BuyCall = { service: string; purpose: string; paid: boolean; fallback: boolean; error?: string };
type Logger = (c: BuyCall) => void | Promise<void>;

let logger: Logger = () => {};
/** Where paid-read receipts are recorded (the buy_calls table on the server). */
export function onBuyCall(fn: Logger) {
  logger = fn;
}

function paidFetch() {
  const phrase = process.env.AGENT_MNEMONIC;
  if (!phrase) return null;
  const account = mnemonicToAccount(phrase);
  return wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: "eip155:42220", client: new ExactEvmScheme(account) }],
    // Pay in USDT, the token the agent already holds.
    paymentRequirementsSelector: (_v, reqs) => reqs.find((r) => r.asset.toLowerCase() === USDT.toLowerCase()) ?? reqs[0],
  });
}

/**
 * Celo reads bought per batch from Chainstack on buy, paid over x402 from the agent wallet.
 * If the paid route fails, the read falls back to Forno and the log says so.
 */
export function paidTransport(purpose = "read") {
  const pay = paidFetch();
  let id = 0;
  return custom({
    async request({ method, params }) {
      const body = JSON.stringify([{ jsonrpc: "2.0", id: ++id, method, params }]);
      if (pay && process.env.BUY_READS !== "0") {
        try {
          const res = await pay(CHAINSTACK, { method: "POST", headers: { "content-type": "application/json" }, body });
          if (res.ok) {
            const [out] = await res.json();
            await logger({ service: "chainstack.celo", purpose, paid: true, fallback: false });
            if (out.error) throw new Error(out.error.message);
            return out.result;
          }
          await logger({ service: "chainstack.celo", purpose, paid: false, fallback: true, error: `http ${res.status}` });
        } catch (e) {
          await logger({ service: "chainstack.celo", purpose, paid: false, fallback: true, error: String(e) });
        }
      }
      const res = await fetch(FORNO, { method: "POST", headers: { "content-type": "application/json" }, body });
      const [out] = await res.json();
      if (out.error) throw new Error(out.error.message);
      return out.result;
    },
  });
}

/** Free reads, for the browser and for polling receipts. */
export function publicClient(): PublicClient {
  return createPublicClient({ chain: celo, transport: http(process.env.CELO_RPC_URL ?? FORNO) }) as PublicClient;
}

/** Agent reads that do the job (budgets, gifts, claims, returns) go through the paid route. */
export function agentReader(purpose: string): PublicClient {
  return createPublicClient({ chain: celo, transport: paidTransport(purpose) }) as PublicClient;
}
