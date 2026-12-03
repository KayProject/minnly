import { db } from "@/lib/db/client";
import { HttpError, requireGiver } from "@/lib/server/auth";
import { body, json, route } from "@/lib/server/http";

export const GET = route(async () => {
  const g = await requireGiver();
  return json(await db()`select id, name, note from people where giver_id = ${g.id} order by name`);
});

export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  const { name, note } = await body<{ name: string; note?: string }>(req);
  const n = String(name ?? "").trim().slice(0, 60);
  if (!n) throw new HttpError(400, "no_name");
  const [p] = await db()`
    insert into people (giver_id, name, note) values (${g.id}, ${n}, ${note ?? null})
    on conflict (giver_id, lower(name)) do update set note = coalesce(excluded.note, people.note)
    returning id, name, note`;
  return json(p);
});
