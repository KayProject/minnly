import { agentReader, onBuyCall } from "@/lib/chain/read";
import { record } from "./lib";

// One paid read through Chainstack on buy.
onBuyCall((c) => record("G6 buy", JSON.stringify(c)));
const block = await agentReader("gate").getBlockNumber();
record("G6 buy", `block ${block}`);
