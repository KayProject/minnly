import { createPublicClient, http, type PublicClient } from "viem";
import { celo } from "viem/chains";

/** Free reads from Celo's public node, safe for the browser. */
export function publicClient(): PublicClient {
  return createPublicClient({ chain: celo, transport: http("https://forno.celo.org") }) as PublicClient;
}
