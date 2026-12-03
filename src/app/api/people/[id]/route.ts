import { db } from "@/lib/db/client";
import { requireGiver } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const DELETE = route(async (_req: Request, ctx: RouteContext<"/api/people/[id]">) => {
  const g = await requireGiver();
  const { id } = await ctx.params;
  await db()`delete from people p where p.id = ${id} and p.giver_id = ${g.id} and not exists (select 1 from gifts where person_id = p.id)`;
  return json({ ok: true });
});
