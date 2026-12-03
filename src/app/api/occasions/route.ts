import { db } from "@/lib/db/client";
import { HttpError, requireGiver } from "@/lib/server/auth";
import { body, json, route } from "@/lib/server/http";
import { parseUsd } from "@/lib/gifts/split";

export const GET = route(async () => {
  const g = await requireGiver();
  return json(await db()`
    select o.id, o.kind, o.month, o.day, o.amount_units::text, o.message, p.name as person
    from occasions o join people p on p.id = o.person_id where o.giver_id = ${g.id} and o.active order by o.month, o.day`);
});

export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  const b = await body<{ personId: string; kind: string; date: string; amount: string; message?: string }>(req);
  const m = String(b.date ?? "").match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) throw new HttpError(400, "bad_date");
  const [p] = await db()`select id from people where id = ${b.personId} and giver_id = ${g.id}`;
  if (!p) throw new HttpError(400, "not_on_list");
  const [o] = await db()`
    insert into occasions (giver_id, person_id, kind, month, day, amount_units, message)
    values (${g.id}, ${p.id}, ${String(b.kind || "occasion").slice(0, 40)}, ${Number(m[1])}, ${Number(m[2])}, ${parseUsd(b.amount).toString()}, ${b.message?.slice(0, 280) ?? null})
    returning id`;
  return json(o);
});
