import { connection } from "next/server";
import { db } from "@/lib/db/client";
import {
  optChanges, replyWhatsApp, signatureValid, STARTED_REPLY, STOPPED_REPLY, tokenMatches, waStopKey, webhookConfig, whatsappConfig,
} from "@/lib/server/whatsapp";

// Meta's subscribe handshake: echo the challenge when the verify token matches.
export async function GET(req: Request) {
  await connection();
  const hook = webhookConfig();
  if (!hook) return new Response("Not configured", { status: 503 });
  const q = new URL(req.url).searchParams;
  if (q.get("hub.mode") === "subscribe" && tokenMatches(q.get("hub.verify_token"), hook.verifyToken))
    return new Response(q.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
  return new Response("Forbidden", { status: 403 });
}

// Signed deliveries from Meta. STOP adds the number to wa_stops, START removes it. Both are safe to repeat,
// so a failure answers 500 and Meta retries.
export async function POST(req: Request) {
  await connection();
  const hook = webhookConfig();
  if (!hook) return new Response("Not configured", { status: 503 });
  const raw = await req.text();
  if (raw.length > 200_000 || !signatureValid(raw, req.headers.get("x-hub-signature-256"), hook.appSecret))
    return new Response("Unauthorized", { status: 401 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const send = whatsappConfig();
  try {
    for (const { from, action } of optChanges(body)) {
      const k = waStopKey(from);
      if (action === "stop") await db()`insert into wa_stops (stop_key) values (${k}) on conflict do nothing`;
      else {
        await db()`delete from wa_stops where stop_key = ${k}`;
        // Gifts still waiting for this number go out on the next daily run.
        await db()`delete from deliveries d using gifts g, people p
          where d.gift_id = g.id and g.person_id = p.id and d.channel = 'whatsapp' and d.status = 'stopped'
            and g.status = 'waiting' and p.whatsapp = ${from}`;
      }
      if (send) await replyWhatsApp(send, from, action === "stop" ? STOPPED_REPLY : STARTED_REPLY).catch(() => {});
    }
  } catch {
    return new Response("Try again", { status: 500 });
  }
  return new Response("ok");
}
