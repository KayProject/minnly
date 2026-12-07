import { HttpError } from "@/lib/server/auth";
import { secretMatches } from "@/lib/server/guard";
import { returnExpired, scheduleOccasions, sendDue } from "@/lib/server/gifts";
import { json, route } from "@/lib/server/http";
import { deliverPending } from "@/lib/server/deliver";
import { notifyWeekly } from "@/lib/server/push";
import { syncPayouts } from "@/lib/server/bankPayout";

export const maxDuration = 300;

// Once a day: turn upcoming occasions into gifts, send what is due, retry unsent emails and WhatsApp messages,
// return what has expired, and catch up bank payouts. On Mondays, givers also get their week's summary.
export const GET = route(async (req: Request) => {
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
  if (!secretMatches(given, process.env.CRON_SECRET)) throw new HttpError(401, "unauthorized");
  const occasions = await scheduleOccasions();
  const sent = await sendDue();
  const delivered = await deliverPending();
  const returned = await returnExpired();
  const weekly = new Date().getUTCDay() === 1 ? await notifyWeekly().catch(() => ({ sent: 0, error: true })) : null;
  const payouts = await syncPayouts().catch(() => ({ error: true }));
  return json({ occasions, sent, delivered, returned, weekly, payouts });
});
