import { describe, expect, it } from "vitest";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { keysFromSignature } from "@/lib/budget/recover";

const b64urlToHex = (s: string) => Buffer.from(s, "base64url").toString("hex");
const buf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;

/** A WebAuthn-style signature: P-256 over authenticatorData || sha256(clientDataJSON), DER encoded. */
function fakeAssertion() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const flat = "0x" + b64urlToHex(jwk.x!) + b64urlToHex(jwk.y!);
  const authenticatorData = Buffer.from("49960de5880e8c687434170f6476605b8fe4aeb9a28632c7995cf3ba831d97630500000001", "hex");
  const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge: "abc", origin: "https://minnly.namite.xyz" }));
  const signed = Buffer.concat([authenticatorData, createHash("sha256").update(clientDataJSON).digest()]);
  const signature = sign("sha256", signed, privateKey);
  return { flat, response: { authenticatorData: buf(authenticatorData), clientDataJSON: buf(clientDataJSON), signature: buf(signature) } };
}

describe("reading a passkey's public key back from its signatures", () => {
  it("lists the true key among the candidates of one signature", async () => {
    const a = fakeAssertion();
    const keys = await keysFromSignature(a.response);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys).toContain(a.flat);
  });

  it("finds only the true key in common between two signatures from the same passkey", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const jwk = publicKey.export({ format: "jwk" });
    const flat = "0x" + b64urlToHex(jwk.x!) + b64urlToHex(jwk.y!);
    const one = async (challenge: string) => {
      const authenticatorData = Buffer.from("49960de5880e8c687434170f6476605b8fe4aeb9a28632c7995cf3ba831d97630500000001", "hex");
      const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge }));
      const signature = sign("sha256", Buffer.concat([authenticatorData, createHash("sha256").update(clientDataJSON).digest()]), privateKey);
      return keysFromSignature({ authenticatorData: buf(authenticatorData), clientDataJSON: buf(clientDataJSON), signature: buf(signature) });
    };
    const [k1, k2] = [await one("first"), await one("second")];
    expect(k1.filter((k) => k2.includes(k))).toEqual([flat]);
  });
});
