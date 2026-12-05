import { describe, expect, it } from "vitest";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { readAssertion, signedBy, type Assertion } from "@/lib/budget/assertion";

const ORIGIN = "https://minnly.namite.xyz";
const RP = "minnly.namite.xyz";
const WALLET = "0x" + "ab".repeat(20);

function passkey() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const pub = "0x" + Buffer.concat([Buffer.from(jwk.x!, "base64url"), Buffer.from(jwk.y!, "base64url")]).toString("hex");
  return { privateKey, pub };
}

function assertion(key: ReturnType<typeof passkey>["privateKey"], o: { origin?: string; rp?: string; flags?: number; type?: string; challenge?: string; handle?: string } = {}): Assertion {
  const client = Buffer.from(JSON.stringify({ type: o.type ?? "webauthn.get", challenge: o.challenge ?? "c1", origin: o.origin ?? ORIGIN }));
  const auth = Buffer.concat([createHash("sha256").update(o.rp ?? RP).digest(), Buffer.from([o.flags ?? 0x05]), Buffer.alloc(4)]);
  const sig = sign("sha256", Buffer.concat([auth, createHash("sha256").update(client).digest()]), { key, dsaEncoding: "der" });
  return { authenticatorData: auth.toString("base64url"), clientDataJSON: client.toString("base64url"), signature: sig.toString("base64url"), userHandle: Buffer.from((o.handle ?? WALLET).slice(2), "hex").toString("base64url") };
}

describe("passkey sign-in", () => {
  const me = passkey();
  const other = passkey();

  it("accepts the wallet's own passkey and names its wallet and challenge", () => {
    const a = assertion(me.privateKey);
    expect(readAssertion(a, { origin: ORIGIN, rpId: RP })).toEqual({ challenge: "c1", wallet: WALLET });
    expect(signedBy(a, me.pub)).toBe(true);
    expect(signedBy(a, "0x04" + me.pub.slice(2))).toBe(true);
  });

  it("refuses a signature from any other passkey", () => {
    expect(signedBy(assertion(other.privateKey), me.pub)).toBe(false);
  });

  it("refuses an assertion that was changed after signing", () => {
    const a = assertion(me.privateKey);
    const swapped = assertion(me.privateKey, { challenge: "c2" });
    expect(signedBy({ ...a, clientDataJSON: swapped.clientDataJSON }, me.pub)).toBe(false);
    expect(signedBy({ ...a, userHandle: Buffer.from("cd".repeat(20), "hex").toString("base64url") }, me.pub)).toBe(true);
  });

  it("ties the wallet to the passkey only through the onchain key, so a swapped wallet fails there", () => {
    const a = assertion(other.privateKey, { handle: WALLET });
    expect(readAssertion(a, { origin: ORIGIN, rpId: RP }).wallet).toBe(WALLET);
    expect(signedBy(a, me.pub)).toBe(false);
  });

  it("refuses another site, another relying party and a create ceremony", () => {
    expect(() => readAssertion(assertion(me.privateKey, { origin: "https://evil.example" }), { origin: ORIGIN, rpId: RP })).toThrow("wrong_site");
    expect(() => readAssertion(assertion(me.privateKey, { rp: "evil.example" }), { origin: ORIGIN, rpId: RP })).toThrow("wrong_site");
    expect(() => readAssertion(assertion(me.privateKey, { type: "webauthn.create" }), { origin: ORIGIN, rpId: RP })).toThrow("wrong_site");
  });

  it("needs the person present and verified", () => {
    expect(() => readAssertion(assertion(me.privateKey, { flags: 0x01 }), { origin: ORIGIN, rpId: RP })).toThrow("not_verified");
    expect(() => readAssertion(assertion(me.privateKey, { flags: 0x04 }), { origin: ORIGIN, rpId: RP })).toThrow("not_verified");
  });

  it("refuses passkeys that carry no wallet, and junk input", () => {
    expect(() => readAssertion(assertion(me.privateKey, { handle: "0xabcd" }), { origin: ORIGIN, rpId: RP })).toThrow("not_a_minnly_passkey");
    expect(() => readAssertion({ ...assertion(me.privateKey), clientDataJSON: "not json!" }, { origin: ORIGIN, rpId: RP })).toThrow("bad_assertion");
    expect(signedBy(assertion(me.privateKey), "0x1234")).toBe(false);
    expect(signedBy({ ...assertion(me.privateKey), signature: "AAAA" }, me.pub)).toBe(false);
  });
});
