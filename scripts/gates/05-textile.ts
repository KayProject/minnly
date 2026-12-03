import { encodeFunctionData, erc20Abi, type Address } from "viem";
import { agentAccount, sendTagged } from "@/lib/chain/agent";
import { USDT, CHAIN_ID } from "@/lib/chain/constants";
import { giftsAbi } from "@/lib/gifts/abi";
import { newClaimKey, Route, signClaim } from "@/lib/gifts/claimKey";
import { quoteCurrency } from "@/lib/gifts/quote";
import { convertAndDeliver } from "@/lib/gifts/settle";
import { explorer, need, record } from "./lib";

// A 1.2 USDT gift claimed as naira: the split route sends the local part to the agent, which
// converts on Textile and delivers cNGN to GATE_RECIPIENT (default: the agent).
const gifts = need("GIFTS_CONTRACT") as Address;
const to = (process.env.GATE_RECIPIENT ?? agentAccount().address) as Address;
const amount = 1_200_000n;
const q = await quoteCurrency("cNGN", amount);
record("G4 textile", `quote local ${q.localUnits} out ${q.localOut} dollars ${q.dollarUnits}`);
if (q.localUnits === 0n) throw new Error("no naira depth right now");
const k = newClaimKey();
await sendTagged({ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [gifts, amount] }), purpose: "gate-approve" });
await sendTagged({ to: gifts, data: encodeFunctionData({ abi: giftsAbi, functionName: "create", args: [k.id, k.address, amount, Math.floor(Date.now() / 1000) + 3600] }), purpose: "gate-create" });
const sig = await signClaim(k.privateKey, gifts, CHAIN_ID, { id: k.id, route: Route.Split, to, localAmount: q.localUnits });
const s = await sendTagged({ to: gifts, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimSplit", args: [k.id, to, q.localUnits, sig] }), purpose: "gate-claim-split" });
record("G4 textile", `split ${explorer(s.hash)}`);
const out = await convertAndDeliver("cNGN", q.localUnits, to, (step, h) => record("G4 textile", `${step} ${explorer(h)}`));
record("G4 textile", `delivered ${out.amount} of ${out.token}${out.fellBack ? ` (fell back: ${out.fellBack})` : ""}`);
