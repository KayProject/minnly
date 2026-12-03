import { caller, limit } from "@/lib/server/guard";
import { body, json, route } from "@/lib/server/http";
import { openGift } from "@/lib/server/recipient";

// Opens a gift for the person holding its link: they prove it with a signature from the link's key.
export const POST = route(async (req: Request, ctx: RouteContext<"/api/claim/[id]/open">) => {
  await limit(`open:${await caller()}`, 60, 600);
  const { proof } = await body<{ proof: string }>(req);
  return json(await openGift((await ctx.params).id, proof));
});
