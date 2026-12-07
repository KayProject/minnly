import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { readWhatsApp, whatsappConfig, giftTemplateParams, sendWhatsApp } = await import("@/lib/server/whatsapp");

describe("WhatsApp numbers", () => {
  it("reads international and local Nigerian forms", () => {
    expect(readWhatsApp("+234 801 234 5678")).toBe("2348012345678");
    expect(readWhatsApp("08012345678")).toBe("2348012345678");
    expect(readWhatsApp("00447700900123")).toBe("447700900123");
    expect(readWhatsApp("(+1) 415-555-0100")).toBe("14155550100");
  });
  it("refuses what isn't a phone number", () => {
    for (const bad of ["", "12345", "+0 801 234", "tolu@example.com", "+2348012345678901234", 42]) expect(readWhatsApp(bad)).toBeNull();
  });
});

describe("WhatsApp sending", () => {
  it("stays off until all three settings exist", () => {
    expect(whatsappConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" })).toBeNull();
    expect(whatsappConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", WHATSAPP_TEMPLATE_NAME: "minnly_gift" })).toEqual({ token: "t", phoneNumberId: "1", template: "minnly_gift", language: "en" });
  });

  it("keeps line breaks out of template values", () => {
    const p = giftTemplateParams({ name: "Tolu\nX", from: "Mum\r\n\tHi", link: "https://minnly.namite.xyz/g/1#k", days: 59.7 });
    expect(p).toEqual(["Tolu X", "Mum Hi", "https://minnly.namite.xyz/g/1#k", "59"]);
  });

  it("posts the template to the Cloud API and returns the message id", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const doFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const id = await sendWhatsApp({ token: "tok", phoneNumberId: "99", template: "minnly_gift", language: "en" }, "2348012345678", ["Tolu", "Mum", "L", "60"], doFetch);
    expect(id).toBe("wamid.1");
    expect(calls[0].url).toBe("https://graph.facebook.com/v25.0/99/messages");
    const sent = JSON.parse(String(calls[0].init.body));
    expect(sent.to).toBe("2348012345678");
    expect(sent.template.name).toBe("minnly_gift");
    expect(sent.template.components[0].parameters.map((x: { text: string }) => x.text)).toEqual(["Tolu", "Mum", "L", "60"]);
  });

  it("throws on Meta's error so the daily run retries", async () => {
    const doFetch = (async () => new Response(JSON.stringify({ error: { code: 131031 } }), { status: 400 })) as unknown as typeof fetch;
    await expect(sendWhatsApp({ token: "t", phoneNumberId: "1", template: "x", language: "en" }, "2348012345678", [], doFetch)).rejects.toThrow("whatsapp_400_131031");
  });
});

describe("WhatsApp opt-out", async () => {
  const { createHmac } = await import("node:crypto");
  const { optChanges, signatureValid, tokenMatches, waStopKey, webhookConfig } = await import("@/lib/server/whatsapp");
  const msg = (from: string, body: string, type = "text") => ({
    entry: [{ changes: [{ value: { messages: [type === "text" ? { from, type, text: { body } } : { from, type, button: { text: body } }] } }] }],
  });

  it("reads STOP and START replies and ignores everything else", () => {
    expect(optChanges(msg("2348012345678", " Stop. "))).toEqual([{ from: "2348012345678", action: "stop" }]);
    expect(optChanges(msg("2348012345678", "UNSUBSCRIBE"))).toEqual([{ from: "2348012345678", action: "stop" }]);
    expect(optChanges(msg("2348012345678", "Stop", "button"))).toEqual([{ from: "2348012345678", action: "stop" }]);
    expect(optChanges(msg("2348012345678", "start"))).toEqual([{ from: "2348012345678", action: "start" }]);
    expect(optChanges(msg("2348012345678", "please don't stop the gifts"))).toEqual([]);
    expect(optChanges(msg("not-a-number", "stop"))).toEqual([]);
    expect(optChanges({ entry: [{ changes: [{ value: { statuses: [{ status: "read" }] } }] }] })).toEqual([]);
    expect(optChanges(null)).toEqual([]);
  });

  it("accepts only Meta's signature over the exact body", () => {
    const raw = JSON.stringify(msg("2348012345678", "stop"));
    const sig = "sha256=" + createHmac("sha256", "app-secret").update(raw).digest("hex");
    expect(signatureValid(raw, sig, "app-secret")).toBe(true);
    expect(signatureValid(raw + " ", sig, "app-secret")).toBe(false);
    expect(signatureValid(raw, sig, "other-secret")).toBe(false);
    expect(signatureValid(raw, null, "app-secret")).toBe(false);
    expect(signatureValid(raw, "sha256=zz", "app-secret")).toBe(false);
  });

  it("checks the handshake token and stays off without both settings", () => {
    expect(tokenMatches("verify-me", "verify-me")).toBe(true);
    expect(tokenMatches("verify-m", "verify-me")).toBe(false);
    expect(tokenMatches(null, "verify-me")).toBe(false);
    expect(webhookConfig({ WHATSAPP_APP_SECRET: "s" })).toBeNull();
    expect(webhookConfig({ WHATSAPP_APP_SECRET: "s", WHATSAPP_VERIFY_TOKEN: "v" })).toEqual({ appSecret: "s", verifyToken: "v" });
  });

  it("keys stops by number without storing it", () => {
    const env = { GIFT_SECRET_KEY: "ab".repeat(32) };
    const k = waStopKey("2348012345678", env);
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(k).not.toContain("2348012345678");
    expect(waStopKey("2348012345678", env)).toBe(k);
    expect(waStopKey("2348012345679", env)).not.toBe(k);
  });
});
