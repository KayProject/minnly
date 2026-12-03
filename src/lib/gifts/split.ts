import { TEXTILE_MIN_UNITS } from "../chain/constants";

export type Split = { localUnits: bigint; dollarUnits: bigint };

/**
 * How much of a gift converts to local currency given what Textile can fill right now.
 * Anything Textile cannot take arrives as USDT. Below Textile's minimum nothing converts.
 */
export function splitGift(giftUnits: bigint, availableUnits: bigint, minUnits = TEXTILE_MIN_UNITS): Split {
  if (giftUnits <= 0n) return { localUnits: 0n, dollarUnits: 0n };
  const local = availableUnits < giftUnits ? availableUnits : giftUnits;
  if (local < minUnits) return { localUnits: 0n, dollarUnits: giftUnits };
  return { localUnits: local, dollarUnits: giftUnits - local };
}

/** Lowest acceptable output after slippage, in basis points. */
export function minOut(quoted: bigint, slippageBps = 100): bigint {
  return (quoted * BigInt(10_000 - slippageBps)) / 10_000n;
}

/** USDT base units to a display string with two decimals, rounded down. */
export function formatUsd(units: bigint): string {
  const cents = units / 10_000n;
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, "0")}`;
}

/** "20", "20.5", "$20.50" to USDT base units. Rejects more than six decimals. */
export function parseUsd(input: string): bigint {
  const s = input.trim().replace(/^\$/, "");
  if (!/^\d+(\.\d{1,6})?$/.test(s)) throw new Error(`not an amount: ${input}`);
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, "0"));
}
