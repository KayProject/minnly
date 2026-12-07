import { db } from "@/lib/db/client";
import { HttpError, requireGiver } from "@/lib/server/auth";
import { body, json, route } from "@/lib/server/http";

export const GET = route(async () => {
  const g = await requireGiver();
  return json(await db()`select id, name, note, from_name, email, whatsapp from people where giver_id = ${g.id} order by name`);
});

export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  const { name, note, fromName } = await body<{ name: string; note?: string; fromName?: string }>(req);
  const from = String(fromName ?? "").trim().slice(0, 40) || null;
  const n = String(name ?? "").trim().slice(0, 60);
  if (!n) throw new HttpError(400, "no_name");
  const [p] = await db()`
    insert into people (giver_id, name, note, from_name) values (${g.id}, ${n}, ${note ?? null}, ${from})
    on conflict (giver_id, lower(name)) do update set note = coalesce(excluded.note, people.note), from_name = coalesce(excluded.from_name, people.from_name)
    returning id, name, note, from_name`;
  return json(p);
});
