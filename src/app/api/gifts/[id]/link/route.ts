import { requireGiver } from "@/lib/server/auth";
import { linkFor } from "@/lib/server/gifts";
import { json, route } from "@/lib/server/http";

export const GET = route(async (_req: Request, ctx: RouteContext<"/api/gifts/[id]/link">) => {
  const g = await requireGiver();
  const { id } = await ctx.params;
  return json({ link: await linkFor(g.id, id) });
});
