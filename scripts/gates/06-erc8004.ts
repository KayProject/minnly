import { encodeFunctionData, parseEventLogs } from "viem";
import { sendTagged } from "@/lib/chain/agent";
import { ERC8004_IDENTITY } from "@/lib/chain/constants";
import { explorer, need, record } from "./lib";

// Registers the agent's ERC-8004 identity from the agent wallet. The registering address owns it.
const uri = need("AGENT_REGISTRATION_URL");
const abi = [
  { type: "function", name: "register", stateMutability: "nonpayable", inputs: [{ name: "agentURI", type: "string" }], outputs: [{ name: "agentId", type: "uint256" }] },
  { type: "event", name: "Transfer", inputs: [{ name: "from", type: "address", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "tokenId", type: "uint256", indexed: true }] },
] as const;
const { hash, receipt } = await sendTagged({ to: ERC8004_IDENTITY, data: encodeFunctionData({ abi, functionName: "register", args: [uri] }), purpose: "erc8004-register" });
const [mint] = parseEventLogs({ abi, logs: receipt.logs, eventName: "Transfer" });
record("G7 erc8004", `agentId ${mint?.args.tokenId} ${explorer(hash)}`);
