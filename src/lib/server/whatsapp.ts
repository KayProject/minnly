import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { oneLine } from "../mail/giftEmail";

export type WhatsAppConfig = { token: string; phoneNumberId: string; template: string; language: string };

/** WhatsApp settings. Without all three values WhatsApp is off and gifts go by email only. */
export function whatsappConfig(env: Record<string, string | undefined> = process.env): WhatsAppConfig | null {
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: phoneNumberId, WHATSAPP_TEMPLATE_NAME: template } = env;
  if (!token || !phoneNumberId || !template) return null;
  return { token, phoneNumberId, template, language: env.WHATSAPP_TEMPLATE_LANG || "en" };
}

/** A WhatsApp number in international form, digits only (2348012345678), or null. A leading 0 is read as Nigerian. */
export function readWhatsApp(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let d = raw.trim().replace(/[\s().-]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (/^0\d{10}$/.test(d)) d = "234" + d.slice(1);
  return /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

/**
 * The approved template's body reads:
 * "Hi {{1}}, {{2}} sent you a gift with Minnly. Open it here: {{3}} The link is for you alone. If it isn't opened within {{4}} days, it goes back to {{2}}. Reply STOP to stop these messages."
 * Template variables may not hold line breaks, tabs or runs of four spaces.
 */
export function giftTemplateParams(p: { name: string; from: string; link: string; days: number }) {
  return [oneLine(p.name, 60), oneLine(p.from, 40), p.link, String(Math.max(1, Math.floor(p.days)))];
}

/** Sends the gift template to one number through the WhatsApp Cloud API. Returns Meta's message id, or throws. */
export async function sendWhatsApp(config: WhatsAppConfig, to: string, params: string[], doFetch: typeof fetch = fetch): Promise<string> {
  const res = await doFetch(`https://graph.facebook.com/v25.0/${config.phoneNumberId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: config.template,
        language: { code: config.language },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
      },
    }),
  });
  const body = (await res.json().catch(() => null)) as { messages?: { id?: unknown }[]; error?: { code?: unknown } } | null;
  const id = body?.messages?.[0]?.id;
  if (!res.ok || typeof id !== "string") throw new Error(`whatsapp_${res.status}_${String(body?.error?.code ?? "error").slice(0, 20)}`);
  return id;
}

/** The opt-out key for a WhatsApp number, keyed with the server secret so the table holds no numbers. */
export function waStopKey(number: string, env: Record<string, string | undefined> = process.env) {
  const secret = env.GIFT_SECRET_KEY;
  if (!secret || secret.length !== 64) throw new Error("GIFT_SECRET_KEY must be 32 bytes of hex");
  return createHmac("sha256", Buffer.from(secret, "hex")).update(`wa-stop:${number}`).digest("hex");
}

/** Webhook settings: the app secret checks Meta's signature, the verify token answers the subscribe handshake. */
export function webhookConfig(env: Record<string, string | undefined> = process.env) {
  const { WHATSAPP_APP_SECRET: appSecret, WHATSAPP_VERIFY_TOKEN: verifyToken } = env;
  return appSecret && verifyToken ? { appSecret, verifyToken } : null;
}

/** True when the X-Hub-Signature-256 header is the HMAC of the raw body under the app secret. */
export function signatureValid(rawBody: string, header: string | null, appSecret: string): boolean {
  const m = header?.match(/^sha256=([0-9a-f]{64})$/i);
  if (!m) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(m[1], "hex"));
}

/** Compares the handshake token in constant time. */
export function tokenMatches(given: string | null, expected: string): boolean {
  if (given === null) return false;
  const h = (v: string) => createHmac("sha256", "minnly-verify").update(v).digest();
  return timingSafeEqual(h(given), h(expected));
}

const STOP_WORDS = new Set(["stop", "unsubscribe", "stop all", "stopall", "cancel", "end", "quit", "opt out", "optout"]);
const START_WORDS = new Set(["start", "unstop", "resume", "subscribe"]);

export type OptChange = { from: string; action: "stop" | "start" };
/** STOP and START replies in a webhook delivery, from text messages and quick-reply buttons. Other messages are ignored. */
export function optChanges(body: unknown): OptChange[] {
  const out: OptChange[] = [];
  const entries = (body as { entry?: unknown })?.entry;
  if (!Array.isArray(entries)) return out;
  for (const e of entries)
    for (const c of (e as { changes?: unknown[] })?.changes ?? []) {
      const messages = (c as { value?: { messages?: unknown[] } })?.value?.messages;
      if (!Array.isArray(messages)) continue;
      for (const m of messages as { from?: unknown; type?: unknown; text?: { body?: unknown }; button?: { text?: unknown } }[]) {
        const from = readWhatsApp(typeof m?.from === "string" ? "+" + m.from : null);
        const raw = m?.type === "text" ? m.text?.body : m?.type === "button" ? m.button?.text : null;
        if (!from || typeof raw !== "string") continue;
        const word = raw.trim().toLowerCase().replace(/[.!\s]+$/g, "").replace(/\s+/g, " ").slice(0, 20);
        if (STOP_WORDS.has(word)) out.push({ from, action: "stop" });
        else if (START_WORDS.has(word)) out.push({ from, action: "start" });
      }
    }
  return out;
}

export const STOPPED_REPLY = "You won't get Minnly gift messages on WhatsApp any more. Reply START to turn them back on.";
export const STARTED_REPLY = "Minnly gift messages on WhatsApp are on again. Reply STOP to stop them.";

/** Sends a plain text reply. Only works inside the 24 hours after the person wrote to us. */
export async function replyWhatsApp(config: WhatsAppConfig, to: string, text: string, doFetch: typeof fetch = fetch): Promise<void> {
  const res = await doFetch(`https://graph.facebook.com/v25.0/${config.phoneNumberId}/messages`, {
    method: "POST",
    headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: text } }),
  });
  if (!res.ok) throw new Error(`whatsapp_reply_${res.status}`);
}
