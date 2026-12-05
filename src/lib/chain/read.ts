import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import { createPublicClient, custom, http, toHex, type PublicClient, type Transport } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { USDT } from "./constants";

const CHAINSTACK = "https://gateway.usebuy.ai/chainstack/celo";
const FORNO = "https://forno.celo.org";

export type BuyCall = { service: string; purpose: string; paid: boolean; fallback: boolean; error?: string };
type Logger = (c: BuyCall) => void | Promise<void>;

let logger: Logger = () => {};

// Public RPCs balance requests across nodes, and a node can trail the one that returned a
// receipt. After the agent's own transaction confirms, state reads are pinned to that block
// so the next simulation, gas estimate, nonce or balance never sees the world before it.
type Floor = { block: bigint; at: number };
let floor: Floor | null = null;
const PIN_MS = 60_000;
/** Block-tag position in each state-reading method's params. */
const BLOCK_ARG: Record<string, number> = { eth_call: 1, eth_estimateGas: 1, eth_getBalance: 1, eth_getTransactionCount: 1, eth_getCode: 1, eth_getStorageAt: 2 };

/** Records a confirmed agent transaction's block as the oldest state reads may see. */
export function noteConfirmed(block: bigint, now = Date.now()) {
  if (!floor || block >= floor.block) floor = { block, at: now };
}

/** Rewrites a "latest"/"pending"/missing block tag to max(head, floor) while the floor is recent. */
export function pinParams(method: string, params: unknown, head: bigint, f: Floor | null = floor, now = Date.now()): unknown {
  if (!needsPin(method, params, f, now)) return params;
  const i = BLOCK_ARG[method];
  const out = [...(params as unknown[])];
  while (out.length < i) out.push(undefined);
  out[i] = toHex(head > f!.block ? head : f!.block);
  return out;
}

function needsPin(method: string, params: unknown, f: Floor | null, now: number) {
  const i = BLOCK_ARG[method];
  if (i === undefined || !f || now - f.at > PIN_MS || !Array.isArray(params)) return false;
  const tag = params[i];
  return tag === undefined || tag === "latest" || tag === "pending";
}

async function forno(method: string, params: unknown) {
  const res = await fetch(FORNO, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const out = await res.json();
  if (out.error) throw new Error(out.error.message);
  return out.result;
}

const BEHIND = /out of range|header not found|unknown block|block not found|missing trie node|not available|block number .* is higher/i;

/** Sends one request; while pinned, waits for a node that has reached the pinned block. */
async function pinnedRequest(send: (method: string, params: unknown) => Promise<unknown>, method: string, params: unknown) {
  if (!needsPin(method, params, floor, Date.now())) return send(method, params);
  for (let i = 0; ; i++) {
    try {
      return await send(method, pinParams(method, params, BigInt(await forno("eth_blockNumber", []))));
    } catch (e) {
      if (i >= 20 || !BEHIND.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

/** Free Celo RPC with the confirmed-block floor applied. Used for agent sends and receipts. */
export function chainTransport(): Transport {
  const inner = http(process.env.CELO_RPC_URL ?? FORNO)({ chain: celo, retryCount: 1 });
  return custom({ request: ({ method, params }) => pinnedRequest((m, ps) => inner.request({ method: m, params: ps } as never), method, params) });
}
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
  async function send(method: string, params: unknown) {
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
  }
  return custom({ request: ({ method, params }) => pinnedRequest(send, method, params) });
}

/** Free reads, for the browser and for polling receipts. */
export function publicClient(): PublicClient {
  return createPublicClient({ chain: celo, transport: chainTransport() }) as PublicClient;
}

/** Agent reads that do the job (budgets, gifts, claims, returns) go through the paid route. */
export function agentReader(purpose: string): PublicClient {
  return createPublicClient({ chain: celo, transport: paidTransport(purpose) }) as PublicClient;
}
