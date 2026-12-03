import { describe, expect, it } from "vitest";
import { formatUsd, minOut, parseUsd, splitGift } from "@/lib/gifts/split";

describe("splitGift", () => {
  it("converts the whole gift when depth covers it", () => {
    expect(splitGift(20_000_000n, 143_000_000_000n)).toEqual({ localUnits: 20_000_000n, dollarUnits: 0n });
  });
  it("converts what is on offer and sends the rest in dollars", () => {
    expect(splitGift(20_000_000n, 3_985_488n)).toEqual({ localUnits: 3_985_488n, dollarUnits: 16_014_512n });
  });
  it("converts nothing below the 1 USDT minimum", () => {
    expect(splitGift(20_000_000n, 900_000n)).toEqual({ localUnits: 0n, dollarUnits: 20_000_000n });
    expect(splitGift(500_000n, 10_000_000n)).toEqual({ localUnits: 0n, dollarUnits: 500_000n });
  });
  it("never loses or invents value", () => {
    for (const [g, a] of [[1n, 0n], [7_000_000n, 6_999_999n], [100_000_000n, 1_000_000n]] as const) {
      const s = splitGift(g, a);
      expect(s.localUnits + s.dollarUnits).toBe(g);
    }
  });
});

describe("amounts", () => {
  it("parses and formats USDT", () => {
    expect(parseUsd("$20")).toBe(20_000_000n);
    expect(parseUsd("0.5")).toBe(500_000n);
    expect(() => parseUsd("1.1234567")).toThrow();
    expect(() => parseUsd("-3")).toThrow();
    expect(formatUsd(16_014_512n)).toBe("16.01");
  });
  it("applies slippage", () => {
    expect(minOut(5359n)).toBe(5305n);
  });
});
