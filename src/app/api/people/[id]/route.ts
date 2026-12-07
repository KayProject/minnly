import { db } from "@/lib/db/client";
import { HttpError, requireGiver } from "@/lib/server/auth";
import { body, json, route } from "@/lib/server/http";
import { readEmail } from "@/lib/mail/giftEmail";
import { readWhatsApp } from "@/lib/server/whatsapp";

// Changes how a person on the giver's list is reached. Gifts already delivered are not resent.
export const PATCH = route(async (req: Request, ctx: RouteContext<"/api/people/[id]">) => {
  const g = await requireGiver();
  const { id } = await ctx.params;
  const b = await body<{ email?: string | null; whatsapp?: string | null }>(req);
  const email = b.email ? readEmail(b.email) : null;
  if (b.email && !email) throw new HttpError(400, "bad_email");
  const whatsapp = b.whatsapp ? readWhatsApp(b.whatsapp) : null;
  if (b.whatsapp && !whatsapp) throw new HttpError(400, "bad_whatsapp");
  const [p] = await db()`
    update people set email = ${email}, whatsapp = ${whatsapp} where id = ${id} and giver_id = ${g.id}
    returning id, name, note, from_name, email, whatsapp`;
  if (!p) throw new HttpError(404, "no_person");
  return json(p);
});

export const DELETE = route(async (_req: Request, ctx: RouteContext<"/api/people/[id]">) => {
  const g = await requireGiver();
  const { id } = await ctx.params;
  await db()`delete from people p where p.id = ${id} and p.giver_id = ${g.id} and not exists (select 1 from gifts where person_id = p.id)`;
  return json({ ok: true });
});
