import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { giftEmail, readEmail, oneLine } = await import("@/lib/mail/giftEmail");
const { mailConfig, sendMail, stopKey, isStopKey, fromHeader } = await import("@/lib/server/mail");

const base = { name: "Tolu", from: "Mum", message: "Happy birthday", link: "https://minnly.namite.xyz/g/0xabc#def", days: 59.6, stopUrl: "https://minnly.namite.xyz/stop?k=1", postal: "Namite Studio, Akure" };

describe("gift email", () => {
  it("carries the link, the message, the opt-out link and the postal address in both parts", () => {
    const m = giftEmail(base);
    expect(m.subject).toBe("Mum sent you something");
    for (const part of [m.text, m.html]) {
      expect(part).toContain(base.link);
      expect(part).toContain("Happy birthday");
      expect(part).toContain(base.stopUrl);
      expect(part).toContain("Namite Studio, Akure");
      expect(part).toContain("59 days");
    }
  });

  it("escapes what the giver typed", () => {
    const m = giftEmail({ ...base, from: "<b>Mum</b>", message: `<script>alert(1)</script>"` });
    expect(m.html).not.toContain("<script>");
    expect(m.html).not.toContain("<b>Mum");
    expect(m.html).toContain("&lt;script&gt;");
  });

  it("keeps line breaks out of the subject", () => {
    expect(giftEmail({ ...base, from: "Mum\r\nBcc: x@y.z" }).subject).not.toMatch(/[\r\n]/);
    expect(oneLine("a\nb")).toBe("a b");
  });

  it("leaves the quote out when there is no message", () => {
    expect(giftEmail({ ...base, message: null }).html).not.toContain("&ldquo;");
  });
});

describe("email addresses", () => {
  it("accepts ordinary addresses and lowercases them", () => {
    expect(readEmail(" Tolu.A@Example.com ")).toBe("tolu.a@example.com");
  });
  it("refuses junk", () => {
    for (const bad of ["", "tolu", "tolu@", "a b@c.com", "a@b", "<a@b.com>", "a@b.com, c@d.com", 5, null, `${"a".repeat(250)}@b.com`]) expect(readEmail(bad)).toBeNull();
  });
});

describe("stop keys", () => {
  const env = { GIFT_SECRET_KEY: "22".repeat(32) };
  it("is the same for the same address in any case, and differs between addresses", () => {
    expect(stopKey("A@b.com", env)).toBe(stopKey("a@b.com ", env));
    expect(stopKey("a@b.com", env)).not.toBe(stopKey("c@b.com", env));
    expect(isStopKey(stopKey("a@b.com", env))).toBe(true);
    expect(stopKey("a@b.com", env)).not.toContain("a@b.com");
  });
  it("depends on the server secret", () => {
    expect(stopKey("a@b.com", env)).not.toBe(stopKey("a@b.com", { GIFT_SECRET_KEY: "33".repeat(32) }));
  });
  it("refuses anything that isn't a key", () => {
    for (const bad of ["", "abc", "z".repeat(64), "A".repeat(64), 1]) expect(isStopKey(bad)).toBe(false);
  });
});

describe("mail settings", () => {
  it("is off without a key", () => {
    expect(mailConfig({})).toBeNull();
  });
  it("refuses to send without a postal address", () => {
    expect(() => mailConfig({ RESEND_API_KEY: "re_x" })).toThrow(/MAIL_POSTAL_ADDRESS/);
  });
});

describe("sending", () => {
  const config = { apiKey: "re_x", from: "Minnly <gifts@minnly.namite.xyz>", postal: "Akure" };
  const mail = { to: "a@b.com", subject: "Mum sent you something", html: "<p>x</p>", text: "x", senderName: "Mum", idempotencyKey: "gift-1-1" };

  it("sends as the giver via Minnly, with no bulk-mail headers, and an idempotency key", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "em_1" }), { status: 200 }));
    expect(await sendMail(config, mail, f as unknown as typeof fetch)).toBe("em_1");
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.from).toBe('"Mum via Minnly" <gifts@minnly.namite.xyz>');
    expect(body.headers).toBeUndefined();
    expect((init.headers as Record<string, string>)["idempotency-key"]).toBe("gift-1-1");
  });

  it("keeps the giver's name from breaking the From header", () => {
    expect(fromHeader("Minnly <g@x.y>", 'Mum" <evil@z.w>\r\nBcc: a@b')).toBe('"Mum evilz.w Bcc ab via Minnly" <g@x.y>');
    expect(fromHeader("Minnly <g@x.y>", "  ")).toBe("Minnly <g@x.y>");
    expect(fromHeader("Minnly <g@x.y>")).toBe("Minnly <g@x.y>");
  });

  it("throws when Resend refuses", async () => {
    const f = async () => new Response(JSON.stringify({ name: "validation_error" }), { status: 422 });
    await expect(sendMail(config, mail, f as unknown as typeof fetch)).rejects.toThrow("resend_422_validation_error");
  });
});
