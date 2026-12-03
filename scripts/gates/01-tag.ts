import { verifyTx } from "@celo/attribution-tags";
import { agentAccount, sendTagged } from "@/lib/chain/agent";
import { explorer, pub, record } from "./lib";

// A zero-value transaction to the agent's own address, gas paid in USDT, carrying the tag.
const me = agentAccount().address;
const { hash } = await sendTagged({ to: me, data: "0x", purpose: "gate-tag" });
const tag = await verifyTx({ client: pub, hash });
record("G1 tag", `${explorer(hash)} codes=${JSON.stringify(tag?.codes ?? null)}`);
if (!tag?.codes?.includes("celo_bd040b962803")) process.exit(1);
