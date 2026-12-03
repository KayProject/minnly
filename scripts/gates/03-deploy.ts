import { readFileSync } from "node:fs";
import { encodeDeployData, type Hex } from "viem";
import { agentAccount, agentWallet } from "@/lib/chain/agent";
import { CELO_TOKEN, UNISWAP_ROUTER, USDC, USDT, USDT_FEE_ADAPTER, XAUT0 } from "@/lib/chain/constants";
import { explorer, pub, record } from "./lib";

// Deploys MinnlyGifts from the agent wallet. Settlement is the agent; swaps allowed into gold, USDC and CELO.
const art = JSON.parse(readFileSync("contracts/out/MinnlyGifts.sol/MinnlyGifts.json", "utf8"));
const data = encodeDeployData({
  abi: art.abi,
  bytecode: art.bytecode.object as Hex,
  args: [USDT, UNISWAP_ROUTER, agentAccount().address, [XAUT0, USDC, CELO_TOKEN]],
});
const hash = await agentWallet().sendTransaction({ data, feeCurrency: USDT_FEE_ADAPTER });
const r = await pub.waitForTransactionReceipt({ hash });
record("deploy", `MinnlyGifts at ${r.contractAddress} ${explorer(hash)} — set GIFTS_CONTRACT in .env`);
