"use client";
import { signerFromPasskey } from "@altananetwork/sdk";
import { p256 } from "@noble/curves/p256";

/**
 * Reopens a wallet whose setup never finished. Altana finds a passkey's public key in its KeyStore,
 * but that entry is only written on the wallet's first transaction. Until then the key is read back
 * from the passkey's own signatures: each signature yields two possible keys, and a second
 * signature picks the right one. A key seen before on this device skips the second prompt.
 */

const cacheKey = (address: string) => `minnly.pk.${address.toLowerCase()}`;
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/** Remembers a passkey's public key for its wallet, so reopening it later needs one prompt. */
export function rememberPasskey(address: string, publicKey: string) {
  try { localStorage.setItem(cacheKey(address), publicKey.toLowerCase()); } catch {}
}

async function assertion(allow?: ArrayBuffer) {
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: allow ? [{ id: allow, type: "public-key" }] : [],
      userVerification: "required",
      timeout: 120_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("cancelled");
  return cred;
}

async function keysFrom(cred: PublicKeyCredential) {
  return keysFromSignature(cred.response as AuthenticatorAssertionResponse);
}

/** The two public keys (flat x||y hex) that could have made this WebAuthn signature. */
export async function keysFromSignature(r: Pick<AuthenticatorAssertionResponse, "clientDataJSON" | "authenticatorData" | "signature">) {
  const clientHash = new Uint8Array(await crypto.subtle.digest("SHA-256", r.clientDataJSON));
  const auth = new Uint8Array(r.authenticatorData);
  const signed = new Uint8Array(auth.length + clientHash.length);
  signed.set(auth);
  signed.set(clientHash, auth.length);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", signed));
  const sig = p256.Signature.fromDER(new Uint8Array(r.signature));
  const out: string[] = [];
  for (const bit of [0, 1]) {
    try {
      out.push("0x" + hex(sig.addRecoveryBit(bit).recoverPublicKey(digest).toRawBytes(false).slice(1)));
    } catch {}
  }
  return out;
}

export async function recoverUnfinishedWallet() {
  const first = await assertion();
  const handle = new Uint8Array((first.response as AuthenticatorAssertionResponse).userHandle ?? new ArrayBuffer(0));
  if (handle.length !== 20) throw new Error("not_a_minnly_passkey");
  const address = "0x" + hex(handle);
  const one = await keysFrom(first);
  let publicKey: string | undefined;
  try {
    const seen = localStorage.getItem(cacheKey(address));
    if (seen && one.includes(seen)) publicKey = seen;
  } catch {}
  if (!publicKey) {
    const two = await keysFrom(await assertion(first.rawId));
    publicKey = one.find((k) => two.includes(k));
  }
  if (!publicKey) throw new Error("passkey_unreadable");
  rememberPasskey(address, publicKey);
  return { address, signer: signerFromPasskey({ kind: "webauthn", id: first.id, publicKey } as Parameters<typeof signerFromPasskey>[0]) };
}
