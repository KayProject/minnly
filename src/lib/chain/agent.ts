import "server-only";
import { withAttribution } from "@celo/attribution-tags";
import { createWalletClient, type Address, type Hex } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { ATTRIBUTION_TAG, USDT_FEE_ADAPTER } from "./constants";
import { chainTransport, noteConfirmed, publicClient } from "./read";

/** The agent's one wallet for the whole event. Its phrase lives only in the server environment. */
export function agentAccount() {
  const phrase = process.env.AGENT_MNEMONIC;
  if (!phrase) throw new Error("AGENT_MNEMONIC is not set");
  return mnemonicToAccount(phrase);
}

/** Every transaction the agent signs goes out through this client, so every one carries the tag. */
export function agentWallet() {
  return createWalletClient({ account: agentAccount(), chain: celo, transport: chainTransport() }).extend(
    withAttribution(ATTRIBUTION_TAG),
  );
}

export type Send = { to: Address; data: Hex; value?: bigint; purpose: string };

/**
 * The single path for agent transactions: simulate, send with gas paid in USDT, report the hash
 * before waiting, then wait for the receipt. A failed simulation sends nothing. Later reads are
 * pinned to the receipt's block, so a back-to-back step sees this one.
 */
export async function sendTagged(tx: Send, onHash?: (hash: Hex) => Promise<void> | void) {
  const wallet = agentWallet();
  const from = wallet.account.address;
  await publicClient().call({ account: from, to: tx.to, data: tx.data, value: tx.value ?? 0n });
  const hash = await wallet.sendTransaction({
    to: tx.to,
    data: tx.data,
    value: tx.value ?? 0n,
    feeCurrency: process.env.AGENT_GAS_IN_CELO === "1" ? undefined : USDT_FEE_ADAPTER,
  });
  await onHash?.(hash);
  const receipt = await publicClient().waitForTransactionReceipt({ hash });
  noteConfirmed(receipt.blockNumber);
  if (receipt.status !== "success") throw new Error(`${tx.purpose} reverted: ${hash}`);
  return { hash, receipt };
}
