import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { giftMessage, pushKeys } = await import("@/lib/server/push");

const g = { id: "g1", name: "Tolu", amount_units: "20000000" };

describe("giver notifications", () => {
  it("are off without VAPID keys", () => {
    expect(pushKeys({})).toBeNull();
    expect(pushKeys({ VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b" })?.subject).toBe("https://minnly.namite.xyz");
  });

  it("say what happened to the gift, in plain words", () => {
    expect(giftMessage("sent", g)).toMatchObject({ title: "Your gift to Tolu is ready", body: "$20 is waiting for Tolu to open.", url: "/app", tag: "gift-g1" });
    expect(giftMessage("claimed", g, { route: "currency", token: "cNGN" })?.body).toBe("They took your $20 as Nigerian naira.");
    expect(giftMessage("claimed", g, { route: "gold" })?.body).toBe("They took your $20 as gold.");
    expect(giftMessage("passed", g, { to: "Ada" })?.body).toBe("They gave your $20 gift to Ada.");
    expect(giftMessage("returned", g)?.body).toContain("$20 is back in your budget");
    expect(giftMessage("delivery_failed", g)?.title).toBe("We couldn't reach Tolu");
  });

  it("stay quiet for events the giver doesn't need", () => {
    for (const k of ["scheduled", "emailed", "whatsapped"]) expect(giftMessage(k, g)).toBeNull();
  });
});

describe("Weekly summary", async () => {
  const { weeklyMessage } = await import("@/lib/server/push");
  it("says what happened, in plain words", () => {
    expect(weeklyMessage({ sent: 3, claimed: 2, passed: 0, returned: 0 })?.body).toBe("3 gifts sent and 2 opened.");
    expect(weeklyMessage({ sent: 1, claimed: 0, passed: 0, returned: 0 })?.body).toBe("1 gift sent.");
    expect(weeklyMessage({ sent: 2, claimed: 1, passed: 1, returned: 1 })?.body).toBe("2 gifts sent, 1 opened, 1 passed on and 1 came back.");
    expect(weeklyMessage({ sent: 0, claimed: 1, passed: 0, returned: 0 })?.body).toBe("1 gift opened.");
  });
  it("stays quiet for an empty week", () => {
    expect(weeklyMessage({ sent: 0, claimed: 0, passed: 0, returned: 0 })).toBeNull();
  });
});
