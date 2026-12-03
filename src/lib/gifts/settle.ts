import "server-only";
import { encodeFunctionData, erc20Abi, toHex, type Address, type Hex } from "viem";
import { agentAccount, sendTagged } from "../chain/agent";
import { agentReader } from "../chain/read";
import { CHAIN_ID, CORRIDORS, TEXTILE_API, USDT, type Corridor } from "../chain/constants";
import type { FirmQuote } from "./quote";

async function takerProof() {
  const account = agentAccount();
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const issuedAt = Date.now();
  const signature = await account.signTypedData({
    domain: { name: "Textile Taker Control", version: "1", chainId: CHAIN_ID },
    types: {
      TakerControl: [
        { name: "taker", type: "address" },
        { name: "chainId", type: "uint256" },
        { name: "nonce", type: "bytes32" },
        { name: "issuedAt", type: "uint256" },
      ],
    },
    primaryType: "TakerControl",
    message: { taker: account.address, chainId: BigInt(CHAIN_ID), nonce, issuedAt: BigInt(issuedAt) },
  });
  return { nonce, issuedAt, signature };
}

/** A firm Textile quote for exactly `sellUnits` USDT into the corridor, bound to the agent wallet. */
export async function requestFirm(corridor: Corridor, sellUnits: bigint): Promise<FirmQuote | { noQuote: string }> {
  const res = await fetch(`${TEXTILE_API}/v2/rfq/request`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chainId: CHAIN_ID,
      sellToken: USDT,
      buyToken: CORRIDORS[corridor].address,
      sellAmount: sellUnits.toString(),
      taker: agentAccount().address,
      takerProof: await takerProof(),
    }),
    signal: AbortSignal.timeout(75_000),
  });
  const body = await res.json();
  const d = body.data;
  if (!res.ok || !d || d.status !== "quoted") return { noQuote: d?.reason ?? body.error?.code ?? `http ${res.status}` };
  return {
    rfqId: d.rfqId,
    claimToken: d.claimToken,
    reactor: d.quote.reactor,
    takerPays: BigInt(d.quote.takerPays),
    buyAmount: BigInt(d.quote.buyAmount),
    expiresAt: d.quote.expiresAt,
    swap: { to: d.transactions.swap.to, data: d.transactions.swap.data },
  };
}

/**
 * Converts USDT the agent received from a split claim and pays the local currency to the
 * recipient. If no firm quote is available, the USDT goes to the recipient instead.
 */
export async function convertAndDeliver(
  corridor: Corridor,
  sellUnits: bigint,
  recipient: Address,
  record: (step: string, hash: Hex) => Promise<void> | void,
): Promise<{ token: Address; amount: bigint; fellBack?: string }> {
  const quote = await requestFirm(corridor, sellUnits);
  if ("noQuote" in quote) {
    await sendTagged(
      { to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [recipient, sellUnits] }), purpose: "fallback-usdt" },
      (h) => record("fallback", h),
    );
    return { token: USDT, amount: sellUnits, fellBack: quote.noQuote };
  }

  const reader = agentReader("claim");
  const me = agentAccount().address;
  const allowance = await reader.readContract({ address: USDT, abi: erc20Abi, functionName: "allowance", args: [me, quote.reactor] });
  if (allowance < quote.takerPays) {
    await sendTagged(
      { to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [quote.reactor, quote.takerPays] }), purpose: "textile-approve" },
      (h) => record("approve", h),
    );
  }
  if (Date.parse(quote.expiresAt) < Date.now()) return convertAndDeliver(corridor, sellUnits, recipient, record);

  const token = CORRIDORS[corridor].address as Address;
  const before = await reader.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [me] });
  const { hash } = await sendTagged({ to: quote.swap.to, data: quote.swap.data, purpose: "textile-swap" }, (h) => record("swap", h));
  await fetch(`${TEXTILE_API}/v2/rfq/${quote.rfqId}/submit`, {
    method: "POST",
    headers: { "content-type": "application/json", "X-Rfq-Claim": quote.claimToken },
    body: JSON.stringify({ txHash: hash }),
  }).catch(() => {});
  const after = await reader.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [me] });
  const received = after - before;
  await sendTagged(
    { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [recipient, received] }), purpose: "deliver-local" },
    (h) => record("deliver", h),
  );
  return { token, amount: received };
}
