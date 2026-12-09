import "server-only";
import { createHmac } from "node:crypto";
import { oneLine } from "../mail/giftEmail";

export type MailConfig = { apiKey: string; from: string; postal: string };

/** Email settings. Without a key email is off; without a postal address nothing is sent. */
export function mailConfig(env: Record<string, string | undefined> = process.env): MailConfig | null {
  if (!env.RESEND_API_KEY) return null;
  const postal = oneLine(env.MAIL_POSTAL_ADDRESS ?? "", 200);
  if (!postal) throw new Error("MAIL_POSTAL_ADDRESS must be set before any email is sent");
  return { apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM || "Minnly <gifts@send.namite.xyz>", postal };
}

/** The opt-out key for an address. It reveals nothing about the address and cannot be made without the server secret. */
export function stopKey(email: string, env: Record<string, string | undefined> = process.env) {
  const secret = env.GIFT_SECRET_KEY;
  if (!secret || secret.length !== 64) throw new Error("GIFT_SECRET_KEY must be 32 bytes of hex");
  return createHmac("sha256", Buffer.from(secret, "hex")).update(`mail-stop:${email.trim().toLowerCase()}`).digest("hex");
}
export const isStopKey = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);

/** `senderName` shows as "{name} via Minnly"; without it the configured sender is used as is. */
type Mail = { to: string; subject: string; html: string; text: string; senderName?: string; idempotencyKey: string };

/** The From header: "{name} via Minnly <address>", with the name stripped of anything that could break the header. */
export function fromHeader(configured: string, senderName?: string) {
  const name = senderName ? oneLine(senderName, 40).replace(/["<>\\,;:@()\[\]]/g, "").trim() : "";
  if (!name) return configured;
  const address = configured.match(/<([^>]+)>/)?.[1] ?? configured.trim();
  return `"${name} via Minnly" <${address}>`;
}

/** Sends one email through Resend. A gift notice is a one-to-one message, so it carries no bulk-mail headers. Returns Resend's id, or throws. */
export async function sendMail(config: MailConfig, m: Mail, doFetch: typeof fetch = fetch): Promise<string> {
  const res = await doFetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${config.apiKey}`, "content-type": "application/json", "idempotency-key": m.idempotencyKey },
    body: JSON.stringify({
      from: fromHeader(config.from, m.senderName), to: [m.to], subject: oneLine(m.subject, 120), html: m.html, text: m.text,
    }),
  });
  const body = (await res.json().catch(() => null)) as { id?: unknown; name?: unknown } | null;
  if (!res.ok || typeof body?.id !== "string") throw new Error(`resend_${res.status}_${String(body?.name ?? "error").slice(0, 40)}`);
  return body.id;
}
