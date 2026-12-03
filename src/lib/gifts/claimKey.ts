import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { keccak256, toHex, type Address, type Hex } from "viem";

/**
 * Each gift has its own claim key. The private half travels only in the gift link (after the #,
 * so it never reaches a server log); the contract stores the public address.
 */
export function newClaimKey(): { privateKey: Hex; address: Address; id: Hex } {
  const privateKey = generatePrivateKey();
  const address = privateKeyToAccount(privateKey).address;
  const id = keccak256(toHex(`minnly:${address}:${Date.now()}:${Math.random()}`));
  return { privateKey, address, id };
}

export function giftLink(origin: string, id: Hex, privateKey: Hex): string {
  return `${origin}/g/${id}#${privateKey.slice(2)}`;
}

export function readFragment(fragment: string): Hex | null {
  const k = fragment.replace(/^#/, "");
  return /^[0-9a-fA-F]{64}$/.test(k) ? (`0x${k}` as Hex) : null;
}

export enum Route {
  Direct = 0,
  Swap = 1,
  Split = 2,
  Pass = 3,
}

export const claimTypes = {
  Claim: [
    { name: "id", type: "bytes32" },
    { name: "route", type: "uint8" },
    { name: "to", type: "address" },
    { name: "tokenOut", type: "address" },
    { name: "fee", type: "uint24" },
    { name: "minOut", type: "uint256" },
    { name: "localAmount", type: "uint256" },
    { name: "newClaimKey", type: "address" },
  ],
} as const;

export function claimDomain(contract: Address, chainId: number) {
  return { name: "MinnlyGifts", version: "1", chainId, verifyingContract: contract } as const;
}

const ZERO: Address = "0x0000000000000000000000000000000000000000";

export type ClaimMessage = {
  id: Hex;
  route: Route;
  to?: Address;
  tokenOut?: Address;
  fee?: number;
  minOut?: bigint;
  localAmount?: bigint;
  newClaimKey?: Address;
};

export function claimMessage(m: ClaimMessage) {
  return {
    id: m.id,
    route: m.route,
    to: m.to ?? ZERO,
    tokenOut: m.tokenOut ?? ZERO,
    fee: m.fee ?? 0,
    minOut: m.minOut ?? 0n,
    localAmount: m.localAmount ?? 0n,
    newClaimKey: m.newClaimKey ?? ZERO,
  };
}

/** Signs a claim with the gift's key. Runs in the recipient's browser; the key never leaves it. */
export async function signClaim(privateKey: Hex, contract: Address, chainId: number, m: ClaimMessage): Promise<Hex> {
  return privateKeyToAccount(privateKey).signTypedData({
    domain: claimDomain(contract, chainId),
    types: claimTypes,
    primaryType: "Claim",
    message: claimMessage(m),
  });
}

/** The text a link holder signs to open a gift. Only the gift's own key can produce it. */
export const openText = (id: Hex) => `Open Minnly gift ${id.toLowerCase()}`;

export function signOpen(privateKey: Hex, id: Hex): Promise<Hex> {
  return privateKeyToAccount(privateKey).signMessage({ message: openText(id) });
}
