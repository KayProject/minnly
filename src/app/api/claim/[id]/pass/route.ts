import type { Address, Hex } from "viem";
import { caller, limit } from "@/lib/server/guard";
import { body, json, route } from "@/lib/server/http";
import { pass } from "@/lib/server/recipient";

export const POST = route(async (req: Request, ctx: RouteContext<"/api/claim/[id]/pass">) => {
  const id = (await ctx.params).id;
  await limit(`claim:${await caller()}`, 10, 600);
  await limit(`claim-gift:${id}`, 5, 600);
  const b = await body<{ newClaimKey: Address; sig: Hex; name?: string }>(req);
  return json(await pass(id as Hex, b.newClaimKey, b.sig, typeof b.name === "string" ? b.name.slice(0, 60) : null));
});
