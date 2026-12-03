import { CHAIN_ID } from "@/lib/chain/constants";
import { json, route } from "@/lib/server/http";

// Public: whether gifts can be created yet, and where.
export const GET = route(async () => {
  const c = process.env.GIFTS_CONTRACT ?? null;
  return json({ ready: Boolean(c), giftsContract: c, chainId: CHAIN_ID });
});
