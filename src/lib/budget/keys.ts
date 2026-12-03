import "server-only";
import { signerFromPrivateKey } from "@altananetwork/sdk";
import { concat, encodeAbiParameters, keccak256, padHex, toBytes, type Address, type Hex } from "viem";
import { publicClient } from "../chain/read";

/** A setup's own session key: derived from the server secret and the setup id, never stored. */
export function sessionKeyFor(setupId: string): Hex {
  const master = process.env.SESSION_SIGNER_KEY as Hex | undefined;
  if (!master || !/^0x[0-9a-fA-F]{64}$/.test(master)) throw new Error("SESSION_SIGNER_KEY is not set");
  return keccak256(concat([master, keccak256(toBytes(`minnly-session:${setupId}`))]));
}

export function sessionPublicFor(setupId: string) {
  const s = signerFromPrivateKey(sessionKeyFor(setupId));
  return { address: s.address, publicKey: s.publicKey };
}

/** The hash an Altana account stores a secp256k1 key under. */
function accountKeyHash(address: Address): Hex {
  return keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "bytes32" }], [2n, keccak256(padHex(address, { size: 32 }))]));
}

const getKeyAbi = [
  {
    name: "getKey",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "keyHash", type: "bytes32" }],
    outputs: [
      {
        name: "key",
        type: "tuple",
        components: [
          { name: "expiry", type: "uint40" },
          { name: "keyType", type: "uint8" },
          { name: "isSuperAdmin", type: "bool" },
          { name: "publicKey", type: "bytes" },
        ],
      },
    ],
  },
] as const;

/**
 * Reads the key from the wallet on Celo. Only the wallet's owner can add a key, so a key found
 * here proves the wallet granted this setup. Returns null when the wallet does not hold it.
 */
export async function keyOnWallet(wallet: Address, keyAddress: Address) {
  try {
    const k = await publicClient().readContract({ address: wallet, abi: getKeyAbi, functionName: "getKey", args: [accountKeyHash(keyAddress)] });
    return { expiry: Number(k.expiry), keyType: k.keyType, isSuperAdmin: k.isSuperAdmin };
  } catch {
    return null;
  }
}
