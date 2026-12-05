import { body, json, route } from "@/lib/server/http";
import { frontSetupFee } from "@/lib/server/setupFee";

// Sends a new budget wallet the CELO for Altana's key registration; the giver pays it back after the grant.
export const POST = route(async (req: Request) => {
  const b = await body<{ wallet?: unknown }>(req);
  return json(await frontSetupFee(b.wallet));
});
