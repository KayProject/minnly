import { agentAccount } from "@/lib/chain/agent";
import { balances } from "./lib";

const me = agentAccount().address;
console.log("agent", me, await balances(me));
