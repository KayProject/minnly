import { describe, expect, it } from "vitest";
import { pad, type Address, type Hex } from "viem";
import { celoShort, feeUnitsFor, paidIn } from "@/lib/budget/fee";

const USDT = "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as Address;
const WALLET = "0x1111111111111111111111111111111111111111" as Address;
const MINNLY = "0x2222222222222222222222222222222222222222" as Address;
const T = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef" as Hex;
const log = (from: Address, to: Address, units: bigint, address = USDT) => ({ address, topics: [T, pad(from), pad(to)] as Hex[], data: pad(`0x${units.toString(16)}`) as Hex });

describe("setup fee", () => {
  it("charges $0.50 a key in USDT units", () => {
    expect(feeUnitsFor(2)).toBe(1_000_000n);
    expect(feeUnitsFor(1)).toBe(500_000n);
  });

  it("fronts 110% of the fee per key, less what the wallet holds", () => {
    expect(celoShort(100n, 2, 0n)).toBe(220n);
    expect(celoShort(100n, 2, 200n)).toBe(20n);
    expect(celoShort(100n, 1, 500n)).toBe(0n);
  });

  it("accepts only a USDT transfer from the wallet to Minnly of at least the fee", () => {
    expect(paidIn([log(WALLET, MINNLY, 1_000_000n)], USDT, WALLET, MINNLY, 1_000_000n)).toBe(true);
    expect(paidIn([log(WALLET, MINNLY, 999_999n)], USDT, WALLET, MINNLY, 1_000_000n)).toBe(false);
    expect(paidIn([log(MINNLY, WALLET, 1_000_000n)], USDT, WALLET, MINNLY, 1_000_000n)).toBe(false);
    expect(paidIn([log(WALLET, WALLET, 1_000_000n)], USDT, WALLET, MINNLY, 1_000_000n)).toBe(false);
    expect(paidIn([log(WALLET, MINNLY, 1_000_000n, MINNLY)], USDT, WALLET, MINNLY, 1_000_000n)).toBe(false);
  });
});
