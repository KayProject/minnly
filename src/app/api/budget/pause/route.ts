import { requireGiver } from "@/lib/server/auth";
import { setPaused } from "@/lib/server/budget";
import { body, json, route } from "@/lib/server/http";

// Pauses or resumes the giver's budget. Nothing is signed: pausing only holds gifts in Minnly.
export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  const { paused } = await body<{ paused?: unknown }>(req);
  if (typeof paused !== "boolean") return json({ error: "bad_request" }, 400);
  await setPaused(g.id, paused);
  return json({ ok: true });
});
