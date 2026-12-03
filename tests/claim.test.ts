import { describe, expect, it } from "vitest";
import { hashTypedData, keccak256, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { claimDomain, claimMessage, claimTypes, giftLink, newClaimKey, readFragment, Route, signClaim } from "@/lib/gifts/claimKey";

// Same inputs as contracts/test/DigestVector.t.sol; the expected value is what the contract computes.
const CONTRACT_DIGEST = "0x10dae2fa63cfde39fe013c0e67bd46c438c6510815ea844a08954f81d89b1583";
const AT = "0x00000000000000000000000000000000000aB1E5";

describe("claim signing", () => {
  it("matches the contract's digest", () => {
    const digest = hashTypedData({
      domain: claimDomain(AT, 42220),
      types: claimTypes,
      primaryType: "Claim",
      message: claimMessage({
        id: keccak256(toHex("vector")),
        route: Route.Swap,
        to: "0x000000000000000000000000000000000000dEaD",
        tokenOut: "0xaf37E8B6C9ED7f6318979f56Fc287d76c30847ff",
        fee: 3000,
        minOut: 5000n,
      }),
    });
    expect(digest).toBe(CONTRACT_DIGEST);
  });

  it("signs with the link key", async () => {
    const k = newClaimKey();
    const sig = await signClaim(k.privateKey, AT, 42220, { id: k.id, route: Route.Direct, to: AT });
    expect(sig).toMatch(/^0x[0-9a-f]{130}$/);
    expect(privateKeyToAccount(k.privateKey).address).toBe(k.address);
  });

  it("round-trips the key through the link fragment", () => {
    const k = newClaimKey();
    const link = giftLink("https://minnly.app", k.id, k.privateKey);
    expect(link.split("#")[0]).not.toContain(k.privateKey.slice(2));
    expect(readFragment(link.split("#")[1])).toBe(k.privateKey);
    expect(readFragment("nothex")).toBeNull();
  });
});
