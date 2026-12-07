import { bankOptions } from "@/lib/server/bankPayout";
import { caller, limit } from "@/lib/server/guard";
import { body, json, route } from "@/lib/server/http";

// The bank option for a gift: naira after fees, the banks Fonbnk can pay, and which contact details are missing.
export const POST = route(async (req: Request, ctx: RouteContext<"/api/claim/[id]/bank">) => {
  await limit(`quote:${await caller()}`, 60, 600);
  const { proof } = await body<{ proof: string }>(req);
  return json(await bankOptions((await ctx.params).id, proof));
});
