import "server-only";
import { encodeFunctionData, isAddress, type Address, type Hex } from "viem";
import { sendTagged } from "../chain/agent";
import { SWAP_TOKENS, USDT, type Corridor, type SwapToken } from "../chain/constants";
import { giftsAbi } from "./abi";
import { convertAndDeliver } from "./settle";

export type ClaimRequest =
  | { route: "dollars"; id: Hex; to: Address; sig: Hex }
  | { route: "gold" | "crypto"; id: Hex; to: Address; token: SwapToken; fee: number; minOut: bigint; sig: Hex }
  | { route: "currency"; id: Hex; to: Address; corridor: Corridor; localUnits: bigint; sig: Hex };

export type Delivered = { token: Address; amount: bigint | null; txs: Hex[]; note?: string };

/**
 * Submits a recipient's signed claim. The signature, made in their browser with the gift's link
 * key, fixes the destination and terms; the agent only pays the gas and, for local currency,
 * converts the part the contract sent to settlement.
 */
export async function submitClaim(contract: Address, c: ClaimRequest): Promise<Delivered> {
  if (!isAddress(c.to)) throw new Error("bad_address");
  const txs: Hex[] = [];
  const keep = (h: Hex) => {
    txs.push(h);
  };

  if (c.route === "dollars") {
    await sendTagged({ to: contract, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimDirect", args: [c.id, c.to, c.sig] }), purpose: "claim-dollars" }, keep);
    return { token: USDT, amount: null, txs };
  }

  if (c.route === "gold" || c.route === "crypto") {
    const token = SWAP_TOKENS[c.token].address;
    await sendTagged(
      { to: contract, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimSwap", args: [c.id, c.to, token, c.fee, c.minOut, c.sig] }), purpose: `claim-${c.token}` },
      keep,
    );
    return { token, amount: null, txs };
  }

  if (c.route !== "currency") throw new Error("unknown_route");
  await sendTagged(
    { to: contract, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimSplit", args: [c.id, c.to, c.localUnits, c.sig] }), purpose: "claim-split" },
    keep,
  );
  const out = await convertAndDeliver(c.corridor, c.localUnits, c.to, (_s, h) => keep(h));
  return { token: out.token, amount: out.amount, txs, note: out.fellBack };
}
