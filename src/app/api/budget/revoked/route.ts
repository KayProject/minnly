import { requireGiver } from "@/lib/server/auth";
import { markRevoked } from "@/lib/server/budget";
import { body, json, route } from "@/lib/server/http";

// Records a revoke the giver signed in their browser.
export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  const { tx } = await body<{ tx: string | null }>(req);
  await markRevoked(g.id, tx);
  return json({ ok: true });
});
