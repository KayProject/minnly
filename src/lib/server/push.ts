import "server-only";
import webpush from "web-push";
import { db } from "../db/client";
import { CORRIDORS, type Corridor } from "../chain/constants";
import { formatUsd } from "../gifts/split";

export type PushMessage = { title: string; body: string; url: string; tag: string };

/** VAPID keys for web push. Without them notifications are off. */
export function pushKeys(env: Record<string, string | undefined> = process.env) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = env;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT || "https://minnly.namite.xyz" };
}

const usd = (units: string) => "$" + formatUsd(BigInt(units)).replace(/\.00$/, "");
const TAKEN: Record<string, string> = { bank: "naira to their bank", gold: "gold", dollars: "dollars", crypto: "crypto" };

/** What the giver is told for a gift event, or null when it isn't worth a notification. */
export function giftMessage(kind: string, g: { id: string; name: string; amount_units: string }, detail: Record<string, unknown> = {}): PushMessage | null {
  const amt = usd(g.amount_units);
  const base = { url: "/app", tag: `gift-${g.id}` };
  switch (kind) {
    case "sent":
      return { ...base, title: `Your gift to ${g.name} is ready`, body: `${amt} is waiting for ${g.name} to open.` };
    case "claimed": {
      const r = String(detail.route ?? "");
      const c = detail.corridor ?? detail.token;
      const corridor = typeof c === "string" && Object.hasOwn(CORRIDORS, c) ? CORRIDORS[c as Corridor].name : null;
      const as = r === "currency" ? (corridor ?? "their own currency") : (TAKEN[r] ?? null);
      return { ...base, title: `${g.name} opened your gift`, body: as ? `They took your ${amt} as ${as}.` : `They opened your ${amt} gift.` };
    }
    case "passed":
      return { ...base, title: `${g.name} passed your gift on`, body: `They gave your ${amt} gift to ${String(detail.to ?? "someone else")}.` };
    case "returned":
      return { ...base, title: `Your gift to ${g.name} came back`, body: `It wasn't opened within 60 days, so ${amt} is back in your budget.` };
    case "failed":
      return { ...base, title: `Your gift to ${g.name} didn't go out`, body: "Open Minnly to see why." };
    case "delivery_failed":
      return { ...base, title: `We couldn't reach ${g.name}`, body: "Open Minnly and share the gift link with them yourself." };
    default:
      return null;
  }
}

export type Week = { sent: number; claimed: number; passed: number; returned: number };

/** The Monday summary, or null for a week with nothing in it. */
export function weeklyMessage(w: Week): PushMessage | null {
  const parts = ([[w.sent, "sent"], [w.claimed, "opened"], [w.passed, "passed on"], [w.returned, "came back"]] as const).filter(([n]) => n > 0);
  if (!parts.length) return null;
  const words = parts.map(([n, what], i) => (i === 0 ? `${n} ${n === 1 ? "gift" : "gifts"} ${what}` : `${n} ${what}`));
  const body = words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
  return { title: "Your week on Minnly", body: `${body[0].toUpperCase()}${body.slice(1)}.`, url: "/app", tag: "weekly" };
}

/** Sends last week's summary to every giver with notifications on and something to report. Once per week. */
export async function notifyWeekly() {
  if (!pushKeys()) return { sent: 0 };
  const rows = await db()`
    select g.giver_id,
      count(*) filter (where e.kind = 'sent')::int as sent,
      count(*) filter (where e.kind = 'claimed')::int as claimed,
      count(*) filter (where e.kind = 'passed')::int as passed,
      count(*) filter (where e.kind = 'returned')::int as returned
    from events e join gifts g on g.id = e.gift_id
    where e.created_at > now() - interval '7 days' and exists (select 1 from push_subs s where s.giver_id = g.giver_id)
    group by g.giver_id`;
  let sent = 0;
  for (const r of rows) {
    const m = weeklyMessage(r as unknown as Week);
    if (!m) continue;
    const [mine] = await db()`
      update givers set summary_week = date_trunc('week', now())::date
      where id = ${r.giver_id} and summary_week is distinct from date_trunc('week', now())::date returning id`;
    if (!mine) continue;
    try {
      if ((await notifyGiver(r.giver_id, m)).sent) sent++;
    } catch {}
  }
  return { sent };
}

/** Sends one message to every browser the giver turned notifications on in. Dead endpoints are removed. */
export async function notifyGiver(giverId: string, m: PushMessage) {
  const keys = pushKeys();
  if (!keys) return { sent: 0 };
  const subs = await db()`select endpoint, p256dh, auth from push_subs where giver_id = ${giverId}`;
  webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(m), { TTL: 24 * 3600, urgency: "normal" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db()`delete from push_subs where endpoint = ${s.endpoint}`;
    }
  }
  return { sent };
}

/** Tells the giver about a gift event. Never throws: a notification must not break the gift. */
export async function notifyGift(giftId: string, kind: string, detail: Record<string, unknown> = {}) {
  try {
    const [g] = await db()`select g.id, g.giver_id, g.amount_units::text, p.name from gifts g join people p on p.id = g.person_id where g.id = ${giftId}`;
    if (!g) return;
    const m = giftMessage(kind, { id: g.id, name: g.name, amount_units: g.amount_units }, detail);
    if (m) await notifyGiver(g.giver_id, m);
  } catch {}
}
