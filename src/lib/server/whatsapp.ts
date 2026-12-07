import "server-only";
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
 * "Hi {{1}}, {{2}} sent you a gift with Minnly. Open it here: {{3}} The link is for you alone. If it isn't opened within {{4}} days, it goes back to {{2}}."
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
