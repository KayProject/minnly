import { requireGiver } from "@/lib/server/auth";
import { body, json, route } from "@/lib/server/http";
import { limit } from "@/lib/server/guard";
import { parseRequest } from "@/lib/gifts/parse";

export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  await limit(`parse:${g.id}`, 40, 3600);
  const { text } = await body<{ text: string }>(req);
  return json(await parseRequest(String(text ?? "").slice(0, 500)));
});
