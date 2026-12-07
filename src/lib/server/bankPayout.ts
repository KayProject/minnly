import "server-only";
import { encodeFunctionData, erc20Abi, type Hex } from "viem";
import { agentAccount, sendTagged } from "../chain/agent";
import { USDT } from "../chain/constants";
import { db } from "../db/client";
import { giftsAbi } from "../gifts/abi";
import { Route } from "../gifts/claimKey";
import { HttpError } from "./auth";
import { withAgentWallet } from "./agentLock";
import { confirmOrder, createOrder, fonbnkConfig, FonbnkError, orderStatus, payoutStage, quoteBank, readAccount, type FonbnkConfig } from "./fonbnk";
import { event, giftsContract } from "./gifts";
import { cached } from "./guard";
import { checkSignature, openGift } from "./recipient";
import { open, seal } from "./secret";
import { readWhatsApp } from "./whatsapp";

// Naira to a bank account. The recipient signs a split claim that sends the whole gift to the agent
// wallet; the agent pays it to the Fonbnk order's deposit address and confirms the order. Funds sit
// with the agent only between those steps, or after a refund until new bank details arrive.

const LIMIT_CODES: Record<string, string> = { AMOUNT_BELOW_MINIMUM: "too_small", AMOUNT_ABOVE_MAXIMUM: "too_large" };
const readEmail = (v: unknown) => (typeof v === "string" && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? v.trim() : null);
const readBank = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(v) ? v : null);

export type BankDetails = { bankCode: string; account: string; phone?: string; email?: string };
type Sealed = { account: string; phone: string; email: string; ip: string };

async function contactFor(chainId: string) {
  const [p] = await db()`select g.id, g.amount_units::text, g.status, p.email, p.whatsapp from gifts g join people p on p.id = g.person_id where g.chain_id = ${chainId}`;
  if (!p) throw new HttpError(404, "not_claimable");
  return p as { id: string; amount_units: string; status: string; email: string | null; whatsapp: string | null };
}

/** What the bank option shows: the naira after fees, the banks, and which contact details are still needed. */
export async function bankOptions(id: string, proof: unknown) {
  const cfg = fonbnkConfig();
  if (!cfg) return { enabled: false as const };
  const v = await openGift(id, proof);
  // A waiting gift, or one whose bank payment came back and needs new details.
  if (v.status !== "waiting" && v.payout?.stage !== "refunded") throw new HttpError(404, "not_claimable");
  const units = BigInt(v.amountUnits);
  const c = await contactFor(id);
  const base = { enabled: true as const, needsEmail: !c.email, needsPhone: !c.whatsapp, to: agentAccount().address, terms: { route: Route.Split, localAmount: units.toString() } };
  try {
    const q = await cached(`bank:${id}`, 20, () => quoteBank(cfg, units));
    return { ...base, ok: true as const, naira: q.naira, rate: q.rate, banks: q.banks, validUntil: new Date(Date.now() + 30_000).toISOString() };
  } catch (e) {
    if (e instanceof FonbnkError && LIMIT_CODES[e.code]) return { ...base, ok: false as const, reason: LIMIT_CODES[e.code] };
    throw new HttpError(409, "no_quote");
  }
}

function readDetails(b: BankDetails, c: { email: string | null; whatsapp: string | null }, ip: string): { bankCode: string; d: Sealed } {
  const bankCode = readBank(b?.bankCode);
  if (!bankCode) throw new HttpError(400, "bad_bank");
  const account = readAccount(b?.account);
  if (!account) throw new HttpError(400, "bad_account");
  const phone = c.whatsapp ?? readWhatsApp(b?.phone);
  if (!phone) throw new HttpError(400, "bad_phone");
  const email = c.email ?? readEmail(b?.email);
  if (!email) throw new HttpError(400, "bad_email");
  return { bankCode, d: { account, phone, email, ip } };
}

/** Opens a Fonbnk order for `units` and stores it on the payout. Throws, leaving nothing moved, if the order doesn't match. */
async function placeOrder(cfg: FonbnkConfig, giftId: string, units: bigint, bankCode: string, d: Sealed, attempt: number) {
  const q = await quoteBank(cfg, units);
  const bank = q.banks.find((x) => x.value === bankCode);
  if (!bank) throw new HttpError(400, "bad_bank");
  const order = await createOrder(cfg, { quoteId: q.quoteId, usdtUnits: units, email: d.email, ip: d.ip, phone: d.phone, bankCode, account: d.account, sender: agentAccount().address, ref: `minnly-${giftId}-${attempt}` });
  if (!order.depositAddress || order.sendUnits !== units) throw new HttpError(409, "no_quote");
  await db()`
    update payouts set order_id = ${order.orderId}, attempt = ${attempt}, provider_status = ${order.status}, bank_code = ${bankCode}, bank_name = ${bank.label},
      account_last4 = ${d.account.slice(-4)}, details_enc = ${seal(JSON.stringify(d))}, naira = ${order.naira || q.naira}, deposit_address = ${order.depositAddress},
      deposit_tx = null, error = null, status = 'held', updated_at = now()
    where gift_id = ${giftId}`;
}

/** Pays a held payout's order from the agent wallet, then tells Fonbnk the transaction hash. */
async function payOrder(cfg: FonbnkConfig, giftId: string) {
  const [p] = await db()`update payouts set status = 'sending', updated_at = now() where gift_id = ${giftId} and status = 'held' and deposit_tx is null returning order_id, deposit_address, usdt_units::text`;
  if (!p) return;
  try {
    const { hash } = await withAgentWallet(() =>
      sendTagged(
        { to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [p.deposit_address, BigInt(p.usdt_units)] }), purpose: "bank-deposit" },
        async (h) => void (await db()`update payouts set deposit_tx = ${h} where gift_id = ${giftId}`),
      ),
    );
    const status = await confirmOrder(cfg, p.order_id, hash).catch(() => null);
    if (status) await db()`update payouts set provider_status = ${status}, updated_at = now() where gift_id = ${giftId}`;
    await event(giftId, "bank_sent", { order: p.order_id, tx: hash });
  } catch (e) {
    const [row] = await db()`select deposit_tx from payouts where gift_id = ${giftId}`;
    // A hash means the transfer was broadcast; only a send that never left goes back to held.
    await db()`update payouts set status = ${row?.deposit_tx ? "sending" : "held"}, error = ${String((e as Error).message).slice(0, 300)}, updated_at = now() where gift_id = ${giftId}`;
  }
}

/** The recipient's signed claim, paid into their bank account. */
export async function claimToBank(id: Hex, sig: Hex, details: BankDetails, ip: string) {
  const cfg = fonbnkConfig();
  if (!cfg) throw new HttpError(404, "bank_off");
  const c = await contactFor(id);
  if (c.status !== "waiting") throw new HttpError(404, "not_claimable");
  const units = BigInt(c.amount_units);
  const agent = agentAccount().address;
  await checkSignature(id, { id, route: Route.Split, to: agent, localAmount: units }, sig);
  const { bankCode, d } = readDetails(details, c, ip);

  const [mine] = await db()`
    insert into payouts (gift_id, bank_code, account_last4, usdt_units) values (${c.id}, ${bankCode}, ${d.account.slice(-4)}, ${units.toString()})
    on conflict (gift_id) do nothing returning gift_id`;
  if (!mine) throw new HttpError(409, "busy");
  try {
    await placeOrder(cfg, c.id, units, bankCode, d, 1);
  } catch (e) {
    await db()`delete from payouts where gift_id = ${c.id}`;
    if (e instanceof HttpError) throw e;
    throw new HttpError(409, e instanceof FonbnkError && LIMIT_CODES[e.code] ? LIMIT_CODES[e.code] : "no_quote");
  }

  const txs: Hex[] = [];
  try {
    await withAgentWallet(() =>
      sendTagged({ to: giftsContract(), data: encodeFunctionData({ abi: giftsAbi, functionName: "claimSplit", args: [id, agent, units, sig] }), purpose: "claim-bank" }, (h) => void txs.push(h)),
    );
  } catch (e) {
    // The claim never landed, so the gift is still waiting; the unpaid order simply expires.
    await db()`delete from payouts where gift_id = ${c.id}`;
    throw e;
  }
  await db()`
    insert into claims (gift_id, recipient, route, token, quote_json, local_units, usd_units, out_units, txs)
    values (${c.id}, ${"bank"}, ${"bank"}, ${"NGN"}, ${db().json({ route: Route.Split, localAmount: units.toString() })}, ${units.toString()}, ${"0"}, ${null}, ${txs})
    on conflict (gift_id) do nothing`;
  await db()`update gifts set status = 'claimed', settled_tx = ${txs[0] ?? null}, secret_enc = null where id = ${c.id}`;
  await event(c.id, "claimed", { route: "bank", txs });
  await payOrder(cfg, c.id);
  return { txs, payout: await payoutView(c.id) };
}

/** New bank details after Fonbnk sent the money back to the agent. Only then is it safe to pay again. */
export async function retryBank(id: string, proof: unknown, details: BankDetails, ip: string) {
  const cfg = fonbnkConfig();
  if (!cfg) throw new HttpError(404, "bank_off");
  await openGift(id, proof);
  const c = await contactFor(id);
  const { bankCode, d } = readDetails(details, c, ip);
  const [p] = await db()`update payouts set status = 'ordering', updated_at = now() where gift_id = ${c.id} and status = 'refunded' returning attempt, usdt_units::text`;
  if (!p) throw new HttpError(409, "busy");
  try {
    await placeOrder(cfg, c.id, BigInt(p.usdt_units), bankCode, d, p.attempt + 1);
  } catch (e) {
    await db()`update payouts set status = 'refunded', updated_at = now() where gift_id = ${c.id}`;
    throw e instanceof HttpError ? e : new HttpError(409, "no_quote");
  }
  await payOrder(cfg, c.id);
  return { payout: await payoutView(c.id) };
}

export type PayoutView = { stage: "sending" | "paid" | "refunded" | "problem"; bank: string | null; last4: string; naira: number | null };

export async function payoutView(giftId: string): Promise<PayoutView | null> {
  const [p] = await db()`select status, bank_name, account_last4, naira from payouts where gift_id = ${giftId}`;
  if (!p) return null;
  const stage = p.status === "paid" ? "paid" : p.status === "refunded" ? "refunded" : p.status === "problem" ? "problem" : "sending";
  return { stage, bank: p.bank_name, last4: p.account_last4, naira: p.naira === null ? null : Number(p.naira) };
}

/** Applies a Fonbnk order status to its payout. Unknown orders are ignored. */
export async function applyStatus(orderId: string, status: string) {
  const stage = payoutStage(status);
  const next = stage === "sending" ? null : stage;
  const [p] = await db()`
    update payouts set provider_status = ${status}, updated_at = now(),
      status = case when status in ('ordering','held') then status when ${next}::text is null then status else ${next}::text end,
      details_enc = case when ${stage} = 'paid' then null else details_enc end
    where order_id = ${orderId} returning gift_id, status`;
  if (p && next) await event(p.gift_id, `bank_${next}`, { order: orderId, status });
  return p ?? null;
}

/** Daily: pays held payouts again (a fresh order if the old one expired) and polls orders still in flight. */
export async function syncPayouts() {
  const cfg = fonbnkConfig();
  if (!cfg) return { off: true };
  let paid = 0, polled = 0;
  const held = await db()`select gift_id, order_id, attempt, bank_code, details_enc, usdt_units::text from payouts where status = 'held' and updated_at < now() - interval '5 minutes' limit 20`;
  for (const p of held) {
    const s = p.order_id ? await orderStatus(cfg, { orderId: p.order_id }).catch(() => null) : null;
    if (s?.status !== "deposit_awaiting" && p.details_enc) {
      try {
        await placeOrder(cfg, p.gift_id, BigInt(p.usdt_units), p.bank_code, JSON.parse(open(p.details_enc)) as Sealed, p.attempt + 1);
      } catch {
        continue;
      }
    }
    await payOrder(cfg, p.gift_id);
    paid++;
  }
  const flying = await db()`select order_id from payouts where status = 'sending' and order_id is not null and updated_at < now() - interval '10 minutes' limit 50`;
  for (const f of flying) {
    const s = await orderStatus(cfg, { orderId: f.order_id }).catch(() => null);
    if (s) {
      await applyStatus(s.orderId, s.status);
      polled++;
    }
  }
  return { paid, polled };
}
