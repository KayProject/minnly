import { createHash, createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const f = await import("@/lib/server/fonbnk");

describe("Fonbnk settings", () => {
  it("stays off until the client ID and secret exist, and defaults to the sandbox", () => {
    expect(f.fonbnkConfig({ FONBNK_CLIENT_ID: "c" })).toBeNull();
    expect(f.fonbnkConfig({ FONBNK_CLIENT_ID: "c", FONBNK_SECRET: "s" })).toEqual({ api: "https://sandbox-api.fonbnk.com", clientId: "c", secret: "s", webhookSecret: null });
    expect(f.fonbnkConfig({ FONBNK_CLIENT_ID: "c", FONBNK_SECRET: "s", FONBNK_API: "https://api.fonbnk.com/" })?.api).toBe("https://api.fonbnk.com");
  });
});

describe("request signing", () => {
  it("signs timestamp:endpoint with the base64-decoded secret, including the query string", () => {
    const secret = Buffer.from("thirty-two bytes of test secret!").toString("base64");
    const want = createHmac("sha256", Buffer.from(secret, "base64")).update("1700000000000:/api/v2/order?orderId=abc").digest("base64");
    expect(f.signRequest("1700000000000", "/api/v2/order?orderId=abc", secret)).toBe(want);
    expect(f.signRequest("1700000000001", "/api/v2/order?orderId=abc", secret)).not.toBe(want);
  });
});

describe("webhook check", () => {
  const body = '{"event":"order-status-change","data":{"order":{"_id":"o1","status":"payout_successful"}}}';
  const sig = createHash("sha256").update(body + createHash("sha256").update("whsec").digest("hex")).digest("hex");
  it("accepts the documented signature", () => expect(f.webhookValid(body, sig, "whsec")).toBe(true));
  it("refuses a changed body, a wrong secret, or a missing header", () => {
    expect(f.webhookValid(body + " ", sig, "whsec")).toBe(false);
    expect(f.webhookValid(body, sig, "other")).toBe(false);
    expect(f.webhookValid(body, null, "whsec")).toBe(false);
    expect(f.webhookValid(body, "abc", "whsec")).toBe(false);
  });
});

describe("reading Fonbnk replies", () => {
  it("takes the naira after fees and the bank list from a quote, sorted by name", () => {
    const q = f.readQuote({
      quoteId: "q1",
      quoteExpiresAt: "2026-12-07T12:00:00Z",
      deposit: { fieldsToCreateOrder: [{ key: "blockchainWalletAddress", type: "string", label: "Your wallet address", required: false }] },
      payout: {
        cashout: { amountBeforeFees: 20513, amountAfterFees: 20000, exchangeRateAfterFees: 1450 },
        fieldsToCreateOrder: [
          { key: "phoneNumber", type: "phone", label: "Phone Number", required: true },
          { key: "bankCode", type: "enum", label: "Bank name", required: true, options: [{ label: "Zenith Bank", value: "057" }, { label: "Access Bank", value: "044" }] },
        ],
      },
    });
    expect(q).toEqual({ quoteId: "q1", expiresAt: "2026-12-07T12:00:00Z", naira: 20000, rate: 1450, banks: [{ value: "044", label: "Access Bank" }, { value: "057", label: "Zenith Bank" }] });
  });

  it("finds the per-order deposit address and the exact amount to send", () => {
    const o = f.readOrder({
      _id: "o1",
      status: "deposit_awaiting",
      deposit: { transferInstructions: { transferDetails: [
        { id: "recipientWalletAddress", label: "Wallet address to send", value: "0x1111111111111111111111111111111111111111" },
        { id: "amountToSend", label: "Amount to send", value: "13.79" },
      ] } },
      payout: { cashout: { amountAfterFees: 20000 } },
    });
    expect(o).toEqual({ orderId: "o1", status: "deposit_awaiting", depositAddress: "0x1111111111111111111111111111111111111111", sendUnits: 13_790_000n, naira: 20000 });
  });

  it("leaves the address empty when it isn't a Celo address", () => {
    expect(f.readOrder({ _id: "o2", status: "deposit_awaiting", deposit: { transferInstructions: { transferDetails: [{ id: "recipientWalletAddress", label: "", value: "TXyz" }] } } }).depositAddress).toBe("");
  });

  it("maps order statuses to what the recipient sees", () => {
    expect(f.payoutStage("payout_successful")).toBe("paid");
    expect(f.payoutStage("refund_successful")).toBe("refunded");
    expect(f.payoutStage("payout_failed")).toBe("problem");
    for (const s of ["deposit_awaiting", "deposit_validating", "deposit_successful", "payout_pending", "refund_initiated"]) expect(f.payoutStage(s)).toBe("sending");
  });

  it("reads 10-digit account numbers only", () => {
    expect(f.readAccount("0123 456 789")).toBe("0123456789");
    for (const bad of ["123456789", "01234567890", "abcdefghij", 123]) expect(f.readAccount(bad)).toBeNull();
  });

  it("sends USDT as a decimal amount", () => expect(f.usdtAmount(13_790_000n)).toBe(13.79));
});
