import { createHash, createPublicKey, verify } from "node:crypto";

/** A WebAuthn sign-in assertion as the browser sends it, every field base64url. */
export type Assertion = { authenticatorData: string; clientDataJSON: string; signature: string; userHandle: string };

export class AssertionError extends Error {}

const b64 = (s: unknown, max = 2048) => {
  if (typeof s !== "string" || !s.length || s.length > max || !/^[A-Za-z0-9_-]+$/.test(s)) throw new AssertionError("bad_assertion");
  return Buffer.from(s, "base64url");
};
const sha256 = (b: Buffer | string) => createHash("sha256").update(b).digest();

/**
 * Checks everything in an assertion except the signature: a sign-in ceremony, for this origin and
 * relying party, with the person present and verified. Returns the challenge it answers and the
 * wallet address the passkey was created for.
 */
export function readAssertion(a: Assertion, expect: { origin: string; rpId: string }) {
  let client: { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown };
  try {
    client = JSON.parse(b64(a.clientDataJSON).toString("utf8"));
  } catch (e) {
    if (e instanceof AssertionError) throw e;
    throw new AssertionError("bad_assertion");
  }
  if (client.type !== "webauthn.get" || client.origin !== expect.origin || client.crossOrigin === true) throw new AssertionError("wrong_site");
  if (typeof client.challenge !== "string" || !client.challenge) throw new AssertionError("bad_assertion");

  const auth = b64(a.authenticatorData);
  if (auth.length < 37 || !auth.subarray(0, 32).equals(sha256(expect.rpId))) throw new AssertionError("wrong_site");
  const flags = auth[32];
  if (!(flags & 0x01) || !(flags & 0x04)) throw new AssertionError("not_verified");

  const handle = b64(a.userHandle, 64);
  if (handle.length !== 20) throw new AssertionError("not_a_minnly_passkey");
  b64(a.signature, 256);
  return { challenge: client.challenge, wallet: `0x${handle.toString("hex")}` as `0x${string}` };
}

/** True when the assertion was signed by this P-256 key (64-byte x|y, with or without the 04 prefix). */
export function signedBy(a: Assertion, publicKey: string) {
  try {
    let raw = Buffer.from(publicKey.replace(/^0x/, ""), "hex");
    if (raw.length === 65 && raw[0] === 4) raw = raw.subarray(1);
    if (raw.length !== 64) return false;
    const key = createPublicKey({ key: { kty: "EC", crv: "P-256", x: raw.subarray(0, 32).toString("base64url"), y: raw.subarray(32).toString("base64url") }, format: "jwk" });
    const data = Buffer.concat([b64(a.authenticatorData), sha256(b64(a.clientDataJSON))]);
    return verify("sha256", data, { key, dsaEncoding: "der" }, b64(a.signature, 256));
  } catch {
    return false;
  }
}
