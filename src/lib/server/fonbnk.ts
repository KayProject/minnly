import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { parseUnits } from "viem";

// Fonbnk off-ramp: USDT on Celo in, naira paid into a Nigerian bank account out.

export type FonbnkConfig = { api: string; clientId: string; secret: string; webhookSecret: string | null };

/** Off until the client ID and signing secret exist. The API host defaults to the sandbox. */
export function fonbnkConfig(env: Record<string, string | undefined> = process.env): FonbnkConfig | null {
  const { FONBNK_CLIENT_ID: clientId, FONBNK_SECRET: secret } = env;
  if (!clientId || !secret) return null;
  return { api: (env.FONBNK_API || "https://sandbox-api.fonbnk.com").replace(/\/$/, ""), clientId, secret, webhookSecret: env.FONBNK_WEBHOOK_SECRET || null };
}

/** Base64 HMAC-SHA256 of `timestamp:endpoint`, keyed with the base64-decoded secret. */
export function signRequest(timestamp: string, endpoint: string, secret: string): string {
  return createHmac("sha256", Buffer.from(secret, "base64")).update(`${timestamp}:${endpoint}`).digest("base64");
}

/** Webhook check: x-signature is hex SHA-256 of the raw body followed by hex SHA-256 of the webhook secret. */
export function webhookValid(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !/^[0-9a-f]{64}$/i.test(header)) return false;
  const inner = createHash("sha256").update(secret).digest("hex");
  const expected = createHash("sha256").update(rawBody + inner).digest();
  return timingSafeEqual(expected, Buffer.from(header, "hex"));
}

export class FonbnkError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

async function call<T>(cfg: FonbnkConfig, method: "GET" | "POST", endpoint: string, body?: unknown): Promise<T> {
  const ts = String(Date.now());
  const res = await fetch(cfg.api + endpoint, {
    method,
    headers: { "content-type": "application/json", "x-client-id": cfg.clientId, "x-timestamp": ts, "x-signature": signRequest(ts, endpoint, cfg.secret) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new FonbnkError(res.status, j.errorCode ?? `http_${res.status}`, j.message ?? "fonbnk error");
  return j as T;
}

const DEPOSIT = { paymentChannel: "crypto", currencyType: "crypto", currencyCode: "CELO_USDT" } as const;
const PAYOUT = { paymentChannel: "bank", currencyType: "fiat", currencyCode: "NGN", countryIsoCode: "NG" } as const;

type Field = { key: string; type: string; label: string; required: boolean; options?: { label: string; value: string }[] };
type Leg = { cashout?: { amountBeforeFees?: number; amountAfterFees?: number; exchangeRateAfterFees?: number }; fieldsToCreateOrder?: Field[] };
type RawQuote = { quoteId: string; quoteExpiresAt: string; deposit: Leg; payout: Leg };

export type Bank = { value: string; label: string };
export type BankQuote = { quoteId: string; expiresAt: string; naira: number; rate: number | null; banks: Bank[] };

/** USDT base units as the decimal amount Fonbnk takes. */
export const usdtAmount = (units: bigint) => Number(units) / 1e6;

/** Prices a whole gift: exactly this much USDT in, naira after fees out, and the banks that can receive it. */
export async function quoteBank(cfg: FonbnkConfig, usdtUnits: bigint): Promise<BankQuote> {
  const q = await call<RawQuote>(cfg, "POST", "/api/v2/quote", { deposit: { ...DEPOSIT, amount: usdtAmount(usdtUnits) }, payout: PAYOUT });
  return readQuote(q);
}

export function readQuote(q: RawQuote): BankQuote {
  const fields = [...(q.deposit?.fieldsToCreateOrder ?? []), ...(q.payout?.fieldsToCreateOrder ?? [])];
  const banks = (fields.find((f) => f.key === "bankCode")?.options ?? [])
    .map((o) => ({ value: String(o.value), label: String(o.label) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return { quoteId: q.quoteId, expiresAt: q.quoteExpiresAt, naira: Number(q.payout?.cashout?.amountAfterFees ?? 0), rate: q.payout?.cashout?.exchangeRateAfterFees ?? null, banks };
}

export type OrderInput = {
  quoteId: string;
  usdtUnits: bigint;
  email: string;
  ip: string;
  phone: string;
  bankCode: string;
  account: string;
  sender: string;
  ref: string;
};

type Detail = { id: string; label: string; value: string };
type RawOrder = { _id: string; status: string; expiresAt?: string; deposit?: { transferInstructions?: { transferDetails?: Detail[] } }; payout?: Leg };

export type BankOrder = { orderId: string; status: string; depositAddress: string; sendUnits: bigint; naira: number };

/** Opens an order. Not idempotent on Fonbnk's side, so callers look up `ref` before retrying. */
export async function createOrder(cfg: FonbnkConfig, o: OrderInput): Promise<BankOrder> {
  const r = await call<{ order: RawOrder }>(cfg, "POST", "/api/v2/order", {
    quoteId: o.quoteId,
    userEmail: o.email,
    userIp: o.ip,
    userCountryIsoCode: "NG",
    deposit: { ...DEPOSIT, amount: usdtAmount(o.usdtUnits) },
    payout: PAYOUT,
    fieldsToCreateOrder: { phoneNumber: o.phone, bankCode: o.bankCode, bankAccountNumber: o.account, blockchainWalletAddress: o.sender },
    orderParams: o.ref,
  });
  return readOrder(r.order);
}

export function readOrder(order: RawOrder): BankOrder {
  const d = order.deposit?.transferInstructions?.transferDetails ?? [];
  const get = (id: string) => d.find((x) => x.id === id)?.value ?? "";
  const address = get("recipientWalletAddress");
  const amount = get("amountToSend").replace(/[^0-9.]/g, "");
  return {
    orderId: order._id,
    status: order.status,
    depositAddress: /^0x[0-9a-fA-F]{40}$/.test(address) ? address : "",
    sendUnits: amount ? parseUnits(amount, 6) : 0n,
    naira: Number(order.payout?.cashout?.amountAfterFees ?? 0),
  };
}

export async function confirmOrder(cfg: FonbnkConfig, orderId: string, txHash: string) {
  const r = await call<{ order: RawOrder } | RawOrder>(cfg, "POST", "/api/v2/order/confirm", { orderId, fieldsToConfirmOrder: { blockchainTransactionHash: txHash } });
  return "order" in r ? r.order.status : r.status;
}

export async function orderStatus(cfg: FonbnkConfig, q: { orderId: string } | { ref: string }) {
  const qs = "orderId" in q ? `orderId=${encodeURIComponent(q.orderId)}` : `orderParams=${encodeURIComponent(q.ref)}`;
  const r = await call<{ order?: RawOrder } & Partial<RawOrder>>(cfg, "GET", `/api/v2/order?${qs}`);
  const o = (r.order ?? r) as RawOrder;
  return o?._id ? { orderId: o._id, status: o.status } : null;
}

/** What a Fonbnk status means for the person waiting on their naira. */
export function payoutStage(status: string): "sending" | "paid" | "refunded" | "problem" {
  if (status === "payout_successful") return "paid";
  if (status === "refund_successful") return "refunded";
  if (["deposit_invalid", "payout_failed", "refund_failed", "deposit_expired", "deposit_canceled"].includes(status)) return "problem";
  return "sending";
}

/** Nigerian account numbers are 10 digits (NUBAN). */
export const readAccount = (v: unknown) => (typeof v === "string" && /^\d{10}$/.test(v.replace(/\s/g, "")) ? v.replace(/\s/g, "") : null);
