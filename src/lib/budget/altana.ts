import "server-only";
import { createClient, CELO, deserializeSession, signerFromPrivateKey, type SerializedSession } from "@altananetwork/sdk";
import { encodeFunctionData, erc20Abi, toHex, type Address, type Hex } from "viem";
import { ATTRIBUTION_TAG, USDT } from "../chain/constants";
import { giftsAbi } from "../gifts/abi";

/** Every budget-wallet transaction carries `altana,celo_bd040b962803`. */
export function altana() {
  return createClient({ chains: [CELO], appCode: ATTRIBUTION_TAG });
}

/**
 * What a giver's session key may do: approve USDT and create gifts in the Minnly contract.
 * Nothing else. The spend cap and expiry are set by the giver when granting.
 */
export function budgetPermissions(giftsContract: Address, capUnits: bigint) {
  return {
    calls: [
      { to: USDT, signature: "approve(address,uint256)" },
      { to: giftsContract, signature: "create(bytes32,address,uint96,uint40)" },
    ],
    spend: [{ limit: capUnits, period: "month" as const, token: USDT }],
  };
}

/** The agent's key that holds every giver's session, kept only in the server environment. */
function sessionSigner() {
  const key = process.env.SESSION_SIGNER_KEY as Hex | undefined;
  if (!key) throw new Error("SESSION_SIGNER_KEY is not set");
  return signerFromPrivateKey(key);
}

/**
 * Sends one gift from a giver's budget wallet: approve exactly the gift amount, then create the
 * gift, in one bundle under the session. A cap, allowlist or expiry breach fails onchain.
 */
export async function sendFromBudget(
  stored: SerializedSession,
  giftsContract: Address,
  gift: { id: Hex; claimKey: Address; amount: bigint; expiresAt: number },
) {
  const session = deserializeSession(stored, sessionSigner());
  const result = await altana().execute({
    session,
    feeToken: USDT,
    calls: [
      { to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [giftsContract, gift.amount] }) },
      {
        to: giftsContract,
        data: encodeFunctionData({ abi: giftsAbi, functionName: "create", args: [gift.id, gift.claimKey, gift.amount, gift.expiresAt] }),
      },
    ],
  });
  return { status: result.status, hash: result.transactionHash, code: result.statusCode };
}

export const newSessionSignerKey = () => toHex(crypto.getRandomValues(new Uint8Array(32)));
