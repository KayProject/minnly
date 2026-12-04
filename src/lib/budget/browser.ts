"use client";
import { createClient, CELO, deserializeSession, serializeSession, type SerializedSession, type Signer } from "@altananetwork/sdk";
import { ATTRIBUTION_TAG, USDT } from "../chain/constants";
import type { Address, Hex } from "viem";
import { publicKeyToAddress } from "viem/accounts";
import { PREVIEW, previewWallet } from "../preview";

export const altanaBrowser = () => createClient({ chains: [CELO], appCode: ATTRIBUTION_TAG });

/** Minnly's session key as the giver's browser sees it: the public half only. It can never sign here. */
function publicSigner(publicKey: Hex): Signer {
  return {
    type: "privateKey",
    address: publicKeyToAddress(publicKey),
    publicKey,
    signDigest: async () => {
      throw new Error("held by Minnly's server");
    },
  };
}

export async function createBudgetWallet() {
  if (PREVIEW) return previewWallet() as ReturnType<ReturnType<typeof altanaBrowser>["createPasskeyWallet"]>;
  return altanaBrowser().createPasskeyWallet({ name: "Minnly gifting budget" });
}

export async function recoverBudgetWallet() {
  if (PREVIEW) return previewWallet() as ReturnType<ReturnType<typeof altanaBrowser>["recoverFromPasskey"]>;
  return altanaBrowser().recoverFromPasskey();
}

type Wallet = Awaited<ReturnType<typeof createBudgetWallet>>;

/**
 * The giver grants Minnly's key a budget: USDT approvals and gift creation only, a monthly cap,
 * and an end date. Signed with the giver's passkey; enforced onchain.
 */
export async function grantBudget(wallet: Wallet, agent: { address: Address; publicKey: Hex; giftsContract: Address }, capUnits: bigint, expiry: number) {
  if (PREVIEW) return { session: {} as SerializedSession, tx: null };
  const client = altanaBrowser();
  const session = await client.grantSession({
    wallet,
    signer: wallet.signer,
    sessionSigner: publicSigner(agent.publicKey),
    permissions: {
      calls: [
        { to: USDT, signature: "approve(address,uint256)" },
        { to: agent.giftsContract, signature: "create(bytes32,address,uint96,uint40)" },
      ],
      spend: [{ limit: capUnits, period: "month", token: USDT }],
    },
    expiry,
    feeToken: USDT,
  } as Parameters<typeof client.grantSession>[0]);
  return { session: serializeSession(session), tx: (session as { transactionHash?: Hex }).transactionHash ?? null };
}

/** Switches the agent off: one transaction, signed with the giver's passkey. */
export async function revokeBudget(wallet: Wallet, stored: SerializedSession) {
  if (PREVIEW) return null;
  const client = altanaBrowser();
  const session = deserializeSession(stored, publicSigner(stored.publicKey));
  const r = await client.revokeSession({ wallet, signer: wallet.signer, session } as Parameters<typeof client.revokeSession>[0]);
  return JSON.stringify(r).match(/0x[0-9a-fA-F]{64}/)?.[0] ?? null;
}
