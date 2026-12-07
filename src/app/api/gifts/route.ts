import { db } from "@/lib/db/client";
import { HttpError, requireGiver } from "@/lib/server/auth";
import { scheduleGift } from "@/lib/server/gifts";
import { body, json, route } from "@/lib/server/http";
import { parseUsd } from "@/lib/gifts/split";
import { readEmail } from "@/lib/mail/giftEmail";
import { readWhatsApp } from "@/lib/server/whatsapp";

export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  const b = await body<{ personId?: string; personName?: string; amount: string; dueDate: string; message?: string; fromName?: string; email?: string | null; whatsapp?: string | null }>(req);
  let personId = b.personId;
  if (!personId && b.personName) {
    const [p] = await db()`select id from people where giver_id = ${g.id} and lower(name) = lower(${b.personName.trim()})`;
    personId = p?.id;
  }
  if (!personId) throw new HttpError(400, "not_on_list");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate ?? "")) throw new HttpError(400, "bad_date");
  const today = new Date().toISOString().slice(0, 10);
  let email: string | null | undefined;
  if (b.email === null || b.email === "") email = null;
  else if (b.email !== undefined && !(email = readEmail(b.email))) throw new HttpError(400, "bad_email");
  let whatsapp: string | null | undefined;
  if (b.whatsapp === null || b.whatsapp === "") whatsapp = null;
  else if (b.whatsapp !== undefined && !(whatsapp = readWhatsApp(b.whatsapp))) throw new HttpError(400, "bad_whatsapp");
  const due = b.dueDate <= today ? new Date() : new Date(`${b.dueDate}T08:00:00Z`);
  return json(await scheduleGift(g.id, personId, parseUsd(b.amount), due, b.message?.slice(0, 280) || null, null, b.fromName, email, whatsapp));
});
