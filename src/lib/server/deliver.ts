import "server-only";
import type { Hex } from "viem";
import { db } from "../db/client";
import { giftLink } from "../gifts/claimKey";
import { giftEmail } from "../mail/giftEmail";
import { mailConfig, sendMail, stopKey } from "./mail";
import { open } from "./secret";
import { giftTemplateParams, sendWhatsApp, waStopKey, whatsappConfig } from "./whatsapp";
import { notifyGift } from "./push";

const origin = () => process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";
const MAX_TRIES = 5;
type Channel = "email" | "whatsapp";

async function waitingGift(giftId: string) {
  const [g] = await db()`
    select g.id, g.chain_id, g.secret_enc, g.message, g.from_name, g.expires_at, g.status, p.name, p.email, p.whatsapp
    from gifts g join people p on p.id = g.person_id where g.id = ${giftId}`;
  return g && g.status === "waiting" && g.secret_enc ? g : null;
}

/**
 * Claims one channel's send for a gift, so the daily run and "send now" never both deliver it.
 * A send cut off mid-way is retried after 10 minutes. Returns the try number, or null if taken.
 */
async function claim(giftId: string, channel: Channel): Promise<number | null> {
  const [c] = await db()`
    insert into deliveries (gift_id, channel, status, tries) values (${giftId}, ${channel}, 'sending', 1)
    on conflict (gift_id, channel) do update
      set status = 'sending', updated_at = now(),
          tries = case when deliveries.status = 'failed' then deliveries.tries + 1 else deliveries.tries end
      where (deliveries.status = 'failed' and deliveries.tries < ${MAX_TRIES})
         or (deliveries.status = 'sending' and deliveries.updated_at < now() - interval '10 minutes')
    returning tries`;
  return c ? Number(c.tries) : null;
}

/** Records that the person opted out of a channel, so the daily retry stops picking the gift up. */
async function markStopped(giftId: string, channel: Channel) {
  await db()`insert into deliveries (gift_id, channel, status, tries) values (${giftId}, ${channel}, 'stopped', 0)
    on conflict (gift_id, channel) do update set status = 'stopped', updated_at = now() where deliveries.status <> 'sent'`;
  return "stopped";
}

async function settle(giftId: string, channel: Channel, send: () => Promise<string>): Promise<string> {
  try {
    const id = await send();
    await db()`update deliveries set status = 'sent', provider_id = ${id}, error = null, updated_at = now() where gift_id = ${giftId} and channel = ${channel}`;
    await db()`insert into events (gift_id, kind, detail) values (${giftId}, ${channel === "email" ? "emailed" : "whatsapped"}, '{}'::jsonb)`;
    return "sent";
  } catch (e) {
    const error = String((e as Error).message ?? e).slice(0, 120);
    const [d] = await db()`update deliveries set status = 'failed', error = ${error}, updated_at = now() where gift_id = ${giftId} and channel = ${channel} returning tries`;
    if (d && Number(d.tries) >= MAX_TRIES) await notifyGift(giftId, "delivery_failed", { channel });
    return "failed";
  }
}

const daysLeft = (expires: Date | string | null) => (expires ? (new Date(expires).getTime() - Date.now()) / 86_400_000 : 60);

/** Emails the gift link to the person, once. Returns "sent", or why it was not. */
export async function emailGift(giftId: string, doFetch: typeof fetch = fetch): Promise<string> {
  const config = mailConfig();
  if (!config) return "mail_off";
  const g = await waitingGift(giftId);
  if (!g?.email) return "no_email";
  const key = stopKey(g.email);
  const [stopped] = await db()`select 1 from mail_stops where stop_key = ${key}`;
  if (stopped) return markStopped(giftId, "email");
  const tries = await claim(giftId, "email");
  if (!tries) return "already";
  const stopUrl = `${origin()}/stop?k=${key}`;
  const mail = giftEmail({ name: g.name, from: g.from_name ?? "Someone", message: g.message, link: giftLink(origin(), g.chain_id, open(g.secret_enc) as Hex), days: daysLeft(g.expires_at), stopUrl, postal: config.postal });
  return settle(giftId, "email", () =>
    sendMail(config, { to: g.email, ...mail, oneClickUrl: `${origin()}/api/mail/stop?k=${key}`, idempotencyKey: `gift-${giftId}-${tries}` }, doFetch),
  );
}

/** Sends the gift link to the person on WhatsApp, once. Off until the WhatsApp settings exist. */
export async function whatsappGift(giftId: string, doFetch: typeof fetch = fetch): Promise<string> {
  const config = whatsappConfig();
  if (!config) return "whatsapp_off";
  const g = await waitingGift(giftId);
  if (!g?.whatsapp) return "no_whatsapp";
  const [stopped] = await db()`select 1 from wa_stops where stop_key = ${waStopKey(g.whatsapp)}`;
  if (stopped) return markStopped(giftId, "whatsapp");
  if (!(await claim(giftId, "whatsapp"))) return "already";
  const params = giftTemplateParams({ name: g.name, from: g.from_name ?? "Someone", link: giftLink(origin(), g.chain_id, open(g.secret_enc) as Hex), days: daysLeft(g.expires_at) });
  return settle(giftId, "whatsapp", () => sendWhatsApp(config, g.whatsapp, params, doFetch));
}

/** Delivers a gift on every channel the person has. A failure never fails the gift; the daily run tries again. */
export async function deliverGift(giftId: string) {
  const [email, whatsapp] = await Promise.all([emailGift(giftId).catch(() => "error"), whatsappGift(giftId).catch(() => "error")]);
  return { email, whatsapp };
}

/** Retries deliveries for waiting gifts that have a contact but no sent message on that channel yet. */
export async function deliverPending() {
  const rows = await db()`
    select g.id from gifts g join people p on p.id = g.person_id
    where g.status = 'waiting' and (p.email is not null or p.whatsapp is not null)
      and exists (
        select 1 from (values ('email', p.email), ('whatsapp', p.whatsapp)) as c(channel, contact)
        left join deliveries d on d.gift_id = g.id and d.channel = c.channel
        where c.contact is not null and (d.gift_id is null or (d.status = 'failed' and d.tries < ${MAX_TRIES})
          or (d.status = 'sending' and d.updated_at < now() - interval '10 minutes')))
    limit 25`;
  const out = [];
  for (const { id } of rows) out.push({ id, ...(await deliverGift(id)) });
  return out;
}
