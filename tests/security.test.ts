import { describe, expect, it, vi } from "vitest";
import { recoverMessageAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

vi.mock("server-only", () => ({}));

const { sessionKeyFor, sessionPublicFor } = await import("@/lib/budget/keys");
const { secretMatches } = await import("@/lib/server/guard");
const { openText, signOpen, newClaimKey } = await import("@/lib/gifts/claimKey");
const { isAdult } = await import("@/lib/age");

process.env.SESSION_SIGNER_KEY = `0x${"11".repeat(32)}`;

describe("per-setup session keys", () => {
  it("is the same key for the same setup and a different key for another", () => {
    expect(sessionKeyFor("a")).toBe(sessionKeyFor("a"));
    expect(sessionKeyFor("a")).not.toBe(sessionKeyFor("b"));
    expect(sessionPublicFor("a").address).toBe(privateKeyToAccount(sessionKeyFor("a")).address);
  });

  it("never equals the master secret", () => {
    expect(sessionKeyFor("a")).not.toBe(process.env.SESSION_SIGNER_KEY);
  });

  it("refuses to run without a well-formed master secret", () => {
    const saved = process.env.SESSION_SIGNER_KEY;
    process.env.SESSION_SIGNER_KEY = "short";
    expect(() => sessionKeyFor("a")).toThrow();
    process.env.SESSION_SIGNER_KEY = saved;
  });
});

describe("opening a gift needs the link's key", () => {
  const id = `0x${"ab".repeat(32)}` as const;

  it("recovers the claim key from the holder's signature", async () => {
    const k = newClaimKey();
    const proof = await signOpen(k.privateKey, id);
    expect(await recoverMessageAddress({ message: openText(id), signature: proof })).toBe(k.address);
  });

  it("does not let a signature for one gift open another", async () => {
    const k = newClaimKey();
    const proof = await signOpen(k.privateKey, id);
    const other = `0x${"cd".repeat(32)}` as const;
    expect(await recoverMessageAddress({ message: openText(other), signature: proof })).not.toBe(k.address);
  });
});

describe("shared secrets", () => {
  it("matches only the exact secret, and never an unset or short one", () => {
    const s = "a-long-enough-cron-secret";
    expect(secretMatches(s, s)).toBe(true);
    expect(secretMatches("wrong", s)).toBe(false);
    expect(secretMatches("undefined", undefined)).toBe(false);
    expect(secretMatches("short", "short")).toBe(false);
    expect(secretMatches(null, s)).toBe(false);
  });
});

describe("age check", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  it("turns 18 on the birthday, not the day before", () => {
    expect(isAdult("2008-12-03", now)).toBe(true);
    expect(isAdult("2008-12-04", now)).toBe(false);
  });
  it("rejects malformed and impossible dates", () => {
    expect(isAdult("03/12/1990", now)).toBeNull();
    expect(isAdult("1990-13-01", now)).toBeNull();
    expect(isAdult("2030-01-01", now)).toBeNull();
  });
});
