import { encodeFunctionData, type Address, type Hex, type PublicClient } from "viem";
import { CHAIN_ID, CORRIDORS, SWAP_TOKENS, TEXTILE_API, UNISWAP_QUOTER, USDT, type Corridor, type SwapToken } from "../chain/constants";
import { splitGift, type Split } from "./split";

const quoterAbi = [
  {
    type: "function",
    name: "quoteExactInputSingle",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "fee", type: "uint24" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [
      { name: "amountOut", type: "uint256" },
      { name: "sqrtPriceX96After", type: "uint160" },
      { name: "initializedTicksCrossed", type: "uint32" },
      { name: "gasEstimate", type: "uint256" },
    ],
  },
] as const;

export type SwapQuote = { token: SwapToken; fee: number; amountOut: bigint };

/** Best Uniswap v3 output for USDT → token across the configured fee tiers. */
export async function quoteSwap(client: PublicClient, token: SwapToken, amountIn: bigint): Promise<SwapQuote | null> {
  const t = SWAP_TOKENS[token];
  let best: SwapQuote | null = null;
  for (const fee of t.fees) {
    try {
      const { data } = await client.call({
        to: UNISWAP_QUOTER,
        data: encodeFunctionData({
          abi: quoterAbi,
          functionName: "quoteExactInputSingle",
          args: [{ tokenIn: USDT, tokenOut: t.address, amountIn, fee, sqrtPriceLimitX96: 0n }],
        }),
      });
      if (!data) continue;
      const amountOut = BigInt(data.slice(0, 66));
      if (!best || amountOut > best.amountOut) best = { token, fee, amountOut };
    } catch {
      // A missing pool or an empty tier quotes nothing; try the next tier.
    }
  }
  return best;
}

type Level = { sellToken: string; buyToken: string; minSellAmount: string; maxSellAmount: string };

/** How much USDT Textile can convert into each corridor right now. */
export async function corridorDepth(): Promise<Record<Corridor, bigint>> {
  const res = await fetch(`${TEXTILE_API}/v2/rfq/levels?chainId=${CHAIN_ID}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`textile levels ${res.status}`);
  const { data } = (await res.json()) as { data: { pairs: Level[] } };
  const out = {} as Record<Corridor, bigint>;
  for (const k of Object.keys(CORRIDORS) as Corridor[]) {
    const pair = data.pairs.find(
      (p) => p.sellToken.toLowerCase() === USDT.toLowerCase() && p.buyToken.toLowerCase() === CORRIDORS[k].address.toLowerCase(),
    );
    out[k] = pair ? BigInt(pair.maxSellAmount) : 0n;
  }
  return out;
}

export type CurrencyQuote = Split & { corridor: Corridor; localOut: bigint };

/** What a recipient receives choosing a local currency: the converted part and the rest in USDT. */
export async function quoteCurrency(corridor: Corridor, giftUnits: bigint): Promise<CurrencyQuote> {
  const depth = (await corridorDepth())[corridor];
  const split = splitGift(giftUnits, depth);
  if (split.localUnits === 0n) return { ...split, corridor, localOut: 0n };
  const res = await fetch(`${TEXTILE_API}/v2/rfq/preview`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chainId: CHAIN_ID, sellToken: USDT, buyToken: CORRIDORS[corridor].address, sellAmount: split.localUnits.toString() }),
    cache: "no-store",
  });
  const { data } = (await res.json()) as { data: { status: string; buyAmount?: string } };
  if (data.status !== "preview" || !data.buyAmount) return { localUnits: 0n, dollarUnits: giftUnits, corridor, localOut: 0n };
  return { ...split, corridor, localOut: BigInt(data.buyAmount) };
}

export type FirmQuote = {
  rfqId: string;
  claimToken: string;
  reactor: Address;
  takerPays: bigint;
  buyAmount: bigint;
  expiresAt: string;
  swap: { to: Address; data: Hex };
};
