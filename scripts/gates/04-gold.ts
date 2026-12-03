import { encodeFunctionData, erc20Abi, type Address } from "viem";
import { agentAccount, sendTagged } from "@/lib/chain/agent";
import { USDT, XAUT0, CHAIN_ID } from "@/lib/chain/constants";
import { giftsAbi } from "@/lib/gifts/abi";
import { newClaimKey, Route, signClaim } from "@/lib/gifts/claimKey";
import { quoteSwap } from "@/lib/gifts/quote";
import { minOut } from "@/lib/gifts/split";
import { explorer, need, pub, record } from "./lib";

// A 1 USDT gift from the agent wallet, claimed as gold into GATE_RECIPIENT (default: the agent).
const gifts = need("GIFTS_CONTRACT") as Address;
const to = (process.env.GATE_RECIPIENT ?? agentAccount().address) as Address;
const amount = 1_000_000n;
const k = newClaimKey();
await sendTagged({ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [gifts, amount] }), purpose: "gate-approve" });
const expires = Math.floor(Date.now() / 1000) + 3600;
const c = await sendTagged({ to: gifts, data: encodeFunctionData({ abi: giftsAbi, functionName: "create", args: [k.id, k.address, amount, expires] }), purpose: "gate-create" });
record("G5 gold", `created ${explorer(c.hash)}`);
const q = await quoteSwap(pub, "XAUT0", amount);
if (!q) throw new Error("no gold quote");
const floor = minOut(q.amountOut);
const sig = await signClaim(k.privateKey, gifts, CHAIN_ID, { id: k.id, route: Route.Swap, to, tokenOut: XAUT0, fee: q.fee, minOut: floor });
const s = await sendTagged({ to: gifts, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimSwap", args: [k.id, to, XAUT0, q.fee, floor, sig] }), purpose: "gate-claim-gold" });
record("G5 gold", `claimed ${q.amountOut} XAUT0 units to ${to} ${explorer(s.hash)}`);
