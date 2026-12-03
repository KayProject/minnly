import { HttpError } from "@/lib/server/auth";
import { secretMatches } from "@/lib/server/guard";
import { returnExpired, scheduleOccasions, sendDue } from "@/lib/server/gifts";
import { json, route } from "@/lib/server/http";

export const maxDuration = 300;

// Once a day: turn upcoming occasions into gifts, send what is due, return what has expired.
export const GET = route(async (req: Request) => {
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
  if (!secretMatches(given, process.env.CRON_SECRET)) throw new HttpError(401, "unauthorized");
  const occasions = await scheduleOccasions();
  const sent = await sendDue();
  const returned = await returnExpired();
  return json({ occasions, sent, returned });
});
