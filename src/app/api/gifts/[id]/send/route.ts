import { db } from "@/lib/db/client";
import { HttpError, requireGiver } from "@/lib/server/auth";
import { sendGift } from "@/lib/server/gifts";
import { json, route } from "@/lib/server/http";

// Send now: the same path the daily run uses.
export const POST = route(async (_req: Request, ctx: RouteContext<"/api/gifts/[id]/send">) => {
  const g = await requireGiver();
  const { id } = await ctx.params;
  const [row] = await db()`select id from gifts where id = ${id} and giver_id = ${g.id}`;
  if (!row) throw new HttpError(404, "no_gift");
  return json(await sendGift(id));
});
