import { db } from "@/lib/db/client";
import { requireGiver } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const DELETE = route(async (_req: Request, ctx: RouteContext<"/api/occasions/[id]">) => {
  const g = await requireGiver();
  const { id } = await ctx.params;
  await db()`update occasions set active = false where id = ${id} and giver_id = ${g.id}`;
  return json({ ok: true });
});
