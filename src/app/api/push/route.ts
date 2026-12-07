import { db } from "@/lib/db/client";
import { HttpError, requireGiver } from "@/lib/server/auth";
import { body, json, route } from "@/lib/server/http";
import { pushKeys } from "@/lib/server/push";

type Sub = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };

function readSub(s: Sub) {
  const { endpoint } = s;
  const p256dh = s.keys?.p256dh;
  const auth = s.keys?.auth;
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !/^https:\/\//.test(endpoint)) throw new HttpError(400, "bad_subscription");
  if (typeof p256dh !== "string" || p256dh.length > 200 || typeof auth !== "string" || auth.length > 100) throw new HttpError(400, "bad_subscription");
  return { endpoint, p256dh, auth };
}

// The public key browsers subscribe with; null when notifications are off.
export const GET = route(async () => json({ key: pushKeys()?.publicKey ?? null }));

export const POST = route(async (req: Request) => {
  const g = await requireGiver();
  const s = readSub(await body<Sub>(req));
  await db()`
    insert into push_subs (endpoint, giver_id, p256dh, auth) values (${s.endpoint}, ${g.id}, ${s.p256dh}, ${s.auth})
    on conflict (endpoint) do update set giver_id = excluded.giver_id, p256dh = excluded.p256dh, auth = excluded.auth`;
  return json({ on: true });
});

export const DELETE = route(async (req: Request) => {
  const g = await requireGiver();
  const s = readSub(await body<Sub>(req));
  await db()`delete from push_subs where endpoint = ${s.endpoint} and giver_id = ${g.id}`;
  return json({ on: false });
});
