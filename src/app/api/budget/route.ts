import type { SerializedSession } from "@altananetwork/sdk";
import { registerBudget } from "@/lib/server/budget";
import { body, json, route } from "@/lib/server/http";

export const POST = route(async (req: Request) => {
  const b = await body<{ session: SerializedSession; grantTx: string | null; feeTx?: string | null }>(req);
  return json(await registerBudget(b));
});
