import { connection, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { caller, limit } from "@/lib/server/guard";
import { isStopKey } from "@/lib/server/mail";

// Stops email to one address. Mail apps post here with one click, from their own servers, so this
// route takes no cookie and skips the same-site check; the key itself is the permission.
export async function POST(req: Request) {
  await connection();
  const k = new URL(req.url).searchParams.get("k");
  if (!isStopKey(k)) return NextResponse.json({ error: "bad_key" }, { status: 400 });
  try {
    await limit(`mailstop:${await caller()}`, 30, 3600);
  } catch {
    return NextResponse.json({ error: "too_many_requests" }, { status: 429 });
  }
  await db()`insert into mail_stops (stop_key) values (${k}) on conflict do nothing`;
  const fromPage = (req.headers.get("content-type") ?? "").includes("application/x-www-form-urlencoded") && req.headers.get("sec-fetch-mode") === "navigate";
  if (fromPage) return NextResponse.redirect(new URL(`/stop?done=1`, req.url), 303);
  return NextResponse.json({ stopped: true }, { headers: { "cache-control": "no-store" } });
}
