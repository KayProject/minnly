import { caller, limit } from "@/lib/server/guard";
import { body, json, route } from "@/lib/server/http";
import { quote, type Choice } from "@/lib/server/recipient";

export const POST = route(async (req: Request, ctx: RouteContext<"/api/claim/[id]/quote">) => {
  await limit(`quote:${await caller()}`, 60, 600);
  const { choice, proof } = await body<{ choice: Choice; proof: string }>(req);
  return json(await quote((await ctx.params).id, choice, proof));
});
