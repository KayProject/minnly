"use client";
import { createClient, CELO, deserializeSession, serializeSession, type SerializedSession, type Signer } from "@altananetwork/sdk";
import { ATTRIBUTION_TAG, USDT } from "../chain/constants";
import { encodeFunctionData, erc20Abi, type Address, type Hex } from "viem";
import { publicKeyToAddress } from "viem/accounts";
import { PREVIEW, previewWallet } from "../preview";
import { recoverUnfinishedWallet, rememberPasskey } from "./recover";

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
  const w = await altanaBrowser().createPasskeyWallet({ name: "Minnly gifting budget" });
  rememberPasskey(w.address, (w.signer as { publicKey: string }).publicKey);
  return w;
}

type Recovered = Awaited<ReturnType<ReturnType<typeof altanaBrowser>["recoverFromPasskey"]>>;

/** Opens the wallet a passkey belongs to, including one whose setup never reached its first transaction. */
export async function recoverBudgetWallet(): Promise<Recovered> {
  if (PREVIEW) return previewWallet() as Promise<Recovered>;
  try {
    return await altanaBrowser().recoverFromPasskey();
  } catch (e) {
    if (!/no keys registered/i.test((e as Error)?.message ?? "")) throw e;
    return (await recoverUnfinishedWallet()) as unknown as Recovered;
  }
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
  if ((session as { status?: string }).status === "failed") throw new Error("grant_failed");
  return { session: serializeSession(session), tx: (session as { transactionHash?: Hex }).transactionHash ?? null };
}

/**
 * Pays Minnly back the one-time setup fee: Altana's key registration, which Minnly paid in CELO.
 * One USDT transfer, signed with the giver's passkey.
 */
export async function paySetupFee(wallet: Wallet, to: Address, units: bigint) {
  if (PREVIEW) return null;
  const r = await altanaBrowser().execute({
    wallet,
    signer: wallet.signer,
    calls: [{ to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, units] }) }],
    feeToken: USDT,
  });
  if (r.status !== "CONFIRMED" || !r.transactionHash) throw new Error("setup_fee_unpaid");
  return r.transactionHash as Hex;
}

/** Switches the agent off: one transaction, signed with the giver's passkey. */
export async function revokeBudget(wallet: Wallet, stored: SerializedSession) {
  if (PREVIEW) return null;
  const client = altanaBrowser();
  const session = deserializeSession(stored, publicSigner(stored.publicKey));
  const r = await client.revokeSession({ wallet, signer: wallet.signer, session } as Parameters<typeof client.revokeSession>[0]);
  if ((r as { status?: string }).status !== "revoked") throw new Error("revoke_failed");
  return JSON.stringify(r).match(/0x[0-9a-fA-F]{64}/)?.[0] ?? null;
}

const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/**
 * Signs in with the passkey made at setup, on this device or any other the passkey reaches.
 * One prompt. Throws with the server's error code when the check fails.
 */
export async function signInWithPasskey() {
  const c = await fetch("/api/auth/challenge", { method: "POST" });
  const { challenge, error } = await c.json();
  if (!c.ok) throw new Error(error);
  if (PREVIEW) return void (await fetch("/api/auth/passkey", { method: "POST", body: "{}" }));
  const cred = (await navigator.credentials.get({
    publicKey: { challenge: fromB64url(challenge), allowCredentials: [], userVerification: "required", timeout: 120_000 },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("cancelled");
  const r = cred.response as AuthenticatorAssertionResponse;
  if (!r.userHandle) throw new Error("not_a_minnly_passkey");
  const res = await fetch("/api/auth/passkey", {
    method: "POST",
    body: JSON.stringify({ authenticatorData: b64url(r.authenticatorData), clientDataJSON: b64url(r.clientDataJSON), signature: b64url(r.signature), userHandle: b64url(r.userHandle) }),
  });
  if (!res.ok) throw new Error((await res.json()).error);
}

const SIGNIN_ERRORS: Record<string, string> = {
  no_budget: "This passkey's setup isn't finished yet. Tap Start a budget, then I've set up before, to pick up where you left off.",
  not_your_passkey: "This passkey doesn't open a Minnly budget. Try another one.",
  not_a_minnly_passkey: "That passkey isn't from Minnly. Pick the one named Minnly gifting budget.",
  challenge_expired: "That took too long. Press Sign in again.",
  not_verified: "Your phone didn't confirm it was you. Try again.",
  wrong_site: "Your phone didn't confirm it was you. Try again.",
  too_many_requests: "Too many tries in a short time. Wait a few minutes.",
};

/** Sign-in failures in words a person can act on. */
export function signInMessage(e: unknown) {
  const err = e as Error & { name?: string };
  if (err?.name === "NotAllowedError" || /not allowed|cancel/i.test(err?.message ?? "")) return "Cancelled. Press Sign in again when you're ready.";
  return SIGNIN_ERRORS[err?.message] ?? "Something went wrong on our side. Try again in a minute.";
}
