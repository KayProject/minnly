import type { Address, Hex } from "viem";

/** Altana charges this per key registered in its KeyStore, in USD with 18 decimals. */
export const KEY_FEE_USD_18 = 500_000_000_000_000_000n;
/** What a giver pays to set up when no key is registered yet: the passkey and Minnly's key. */
export const SETUP_FEE_UNITS = 1_000_000n;

/** USDT units owed for registering `keys` keys at Altana's fee. */
export function feeUnitsFor(keys: number, feeUsd18 = KEY_FEE_USD_18) {
  return (feeUsd18 * BigInt(keys)) / 1_000_000_000_000n;
}

/**
 * CELO the wallet still needs before its grant: each registration sends 110% of the fee (Altana
 * refunds the extra), less what the wallet already holds.
 */
export function celoShort(feeWei: bigint, keys: number, held: bigint) {
  const need = ((feeWei * 110n) / 100n) * BigInt(keys);
  return need > held ? need - held : 0n;
}

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const topicAddress = (t: Hex) => ("0x" + t.slice(26)).toLowerCase();

/** True when the logs hold a USDT transfer of at least `units` from `from` to `to`. */
export function paidIn(logs: readonly { address: Address; topics: readonly Hex[]; data: Hex }[], usdt: Address, from: Address, to: Address, units: bigint) {
  return logs.some(
    (l) =>
      l.address.toLowerCase() === usdt.toLowerCase() &&
      l.topics[0] === TRANSFER_TOPIC &&
      l.topics.length === 3 &&
      topicAddress(l.topics[1]) === from.toLowerCase() &&
      topicAddress(l.topics[2]) === to.toLowerCase() &&
      BigInt(l.data) >= units,
  );
}
