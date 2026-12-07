import "server-only";
import type { SerializedSession } from "@altananetwork/sdk";
import { encodeFunctionData, type Address, type Hex } from "viem";
import { sendTagged } from "../chain/agent";
import { withAgentWallet } from "./agentLock";
import { onBuyCall, agentReader } from "../chain/read";
import { GIFT_WINDOW_SECONDS } from "../chain/constants";
import { sendFromBudget } from "../budget/altana";
import { db } from "../db/client";
import { giftsAbi } from "../gifts/abi";
import { giftLink, newClaimKey } from "../gifts/claimKey";
import { HttpError } from "./auth";
import { open, seal } from "./secret";
import { deliverGift } from "./deliver";
import { notifyGift } from "./push";

/** Sends the link by email and WhatsApp; true if the email went. A failed send never fails the gift. */
const emailed = async (giftId: string) => (await deliverGift(giftId)).email === "sent";

export function giftsContract(): Address {
  const a = process.env.GIFTS_CONTRACT;
  if (!a) throw new HttpError(503, "contract_not_deployed");
  return a as Address;
}

export const origin = () => process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";

// Every paid read lands in the buy log.
onBuyCall(async (c) => {
  await db()`insert into buy_calls (service, purpose, paid, fallback, error) values (${c.service}, ${c.purpose}, ${c.paid}, ${c.fallback}, ${c.error ?? null})`;
});

/** Records what happened to a gift, and tells its giver when it matters to them. */
export async function event(giftId: string | null, kind: string, detail: object = {}) {
  await db()`insert into events (gift_id, kind, detail) values (${giftId}, ${kind}, ${db().json(detail as never)})`;
  if (giftId) await notifyGift(giftId, kind, detail as Record<string, unknown>);
}

/**
 * Schedules a gift; nothing moves until it is due. `fromName`, `email` and `whatsapp` are kept on the person
 * for next time (`null` clears one, `undefined` leaves it).
 */
export async function scheduleGift(giverId: string, personId: string, amountUnits: bigint, dueAt: Date, message: string | null, occasionId: string | null = null, fromName?: string, email?: string | null, whatsapp?: string | null) {
  const [person] = await db()`select id, from_name from people where id = ${personId} and giver_id = ${giverId}`;
  if (!person) throw new HttpError(400, "not_on_list");
  const from = String(fromName ?? "").trim().slice(0, 40) || person.from_name;
  if (!from) throw new HttpError(400, "no_from");
  if (amountUnits <= 0n || amountUnits > 1_000_000_000n) throw new HttpError(400, "bad_amount");
  const [b] = await db()`select cap_units, expires_at, revoked_at from budgets where giver_id = ${giverId}`;
  if (!b) throw new HttpError(400, "no_budget");
  if (b.revoked_at) throw new HttpError(400, "budget_revoked");
  if (new Date(b.expires_at) < dueAt) throw new HttpError(400, "budget_expired");
  if (amountUnits + FEE_ROOM_UNITS > BigInt(b.cap_units)) throw new HttpError(400, "over_cap");
  const [g] = await db()`
    insert into gifts (giver_id, person_id, occasion_id, amount_units, message, due_at, from_name)
    values (${giverId}, ${personId}, ${occasionId}, ${amountUnits.toString()}, ${message}, ${dueAt}, ${from})
    returning id, status, due_at`;
  if (from !== person.from_name) await db()`update people set from_name = ${from} where id = ${personId}`;
  if (email !== undefined) await db()`update people set email = ${email} where id = ${personId}`;
  if (whatsapp !== undefined) await db()`update people set whatsapp = ${whatsapp} where id = ${personId}`;
  await event(g.id, "scheduled", { dueAt });
  return g;
}

/**
 * Network fees are paid in USDT from the budget wallet, and Celo counts them towards the monthly
 * limit. Minnly keeps this much room per gift so a gift near the limit is held back here instead
 * of failing onchain.
 */
export const FEE_ROOM_UNITS = 50_000n;

/** USDT sent from this budget since the start of the current calendar month (UTC), with fee room per gift. */
async function spentThisMonth(giverId: string): Promise<bigint> {
  const [r] = await db()`
    select coalesce(sum(amount_units), 0)::text as s, count(*)::int as n from gifts
    where giver_id = ${giverId} and status in ('waiting','claimed','passed','returned','sending')
      and create_tx is not null and created_at >= date_trunc('month', now())`;
  return BigInt(r.s) + BigInt(r.n) * FEE_ROOM_UNITS;
}

/**
 * Sends one gift from the giver's budget wallet. The row is locked and moved to `sending` first;
 * a crash leaves it there, and the next run checks the chain before trying again, so a gift is
 * never sent twice.
 */
export async function sendGift(giftId: string): Promise<{ status: string; link?: string; tx?: string; failure?: string; emailed?: boolean }> {
  const contract = giftsContract();
  const claimed = await db().begin(async (tx) => {
    const [g] = await tx`
      select g.*, b.session_json, b.key_id, b.cap_units, b.revoked_at, b.paused_at, b.expires_at as budget_expires
      from gifts g join budgets b on b.giver_id = g.giver_id
      where g.id = ${giftId} and g.status in ('scheduled','sending') for update of g skip locked`;
    if (!g) return null;
    if (g.paused_at && g.status === "scheduled") return { paused: true } as const;
    if (!g.chain_id) {
      const k = newClaimKey();
      await tx`update gifts set chain_id = ${k.id}, claim_key = ${k.address}, secret_enc = ${seal(k.privateKey)}, status = 'sending' where id = ${giftId}`;
      g.chain_id = k.id;
      g.claim_key = k.address;
      g.secret_enc = seal(k.privateKey);
    } else {
      await tx`update gifts set status = 'sending' where id = ${giftId}`;
    }
    return g;
  });
  if (!claimed) return { status: "busy" };
  if ("paused" in claimed) return { status: "paused" };
  const g = claimed;

  // A previous attempt may have landed: if the contract already holds this gift, just record it.
  const onchain = (await agentReader("send").readContract({ address: contract, abi: giftsAbi, functionName: "gifts", args: [g.chain_id as Hex] })) as readonly unknown[];
  if (Number(onchain[4]) !== 0) {
    await db()`update gifts set status = 'waiting', expires_at = to_timestamp(${Number(onchain[3])}) where id = ${giftId}`;
    return { status: "waiting", link: giftLink(origin(), g.chain_id, open(g.secret_enc) as Hex), emailed: await emailed(giftId) };
  }

  const fail = async (failure: string) => {
    await db()`update gifts set status = 'failed', failure = ${failure} where id = ${giftId}`;
    await event(giftId, "failed", { failure });
    return { status: "failed", failure };
  };
  if (g.revoked_at) return fail("budget_revoked");
  if (new Date(g.budget_expires) < new Date()) return fail("budget_expired");
  if ((await spentThisMonth(g.giver_id)) + BigInt(g.amount_units) + FEE_ROOM_UNITS > BigInt(g.cap_units)) return fail("over_cap");

  const expiresAt = Math.floor(Date.now() / 1000) + Math.min(GIFT_WINDOW_SECONDS, 60 * 86400) - 300;
  const r = await sendFromBudget(g.session_json as SerializedSession, g.key_id, contract, {
    id: g.chain_id as Hex,
    claimKey: g.claim_key as Address,
    amount: BigInt(g.amount_units),
    expiresAt,
  });
  if (r.status !== "CONFIRMED" || !r.hash) return fail(`onchain_${r.code ?? r.status}`);
  await db()`update gifts set status = 'waiting', create_tx = ${r.hash}, expires_at = to_timestamp(${expiresAt}) where id = ${giftId}`;
  await event(giftId, "sent", { tx: r.hash });
  return { status: "waiting", tx: r.hash, link: giftLink(origin(), g.chain_id, open(g.secret_enc) as Hex), emailed: await emailed(giftId) };
}

/** Sends every gift whose day has come. */
export async function sendDue() {
  const due = await db()`
    select g.id from gifts g join budgets b on b.giver_id = g.giver_id
    where g.status = 'scheduled' and g.due_at <= now() and b.paused_at is null order by g.due_at limit 25`;
  const out = [];
  for (const { id } of due) out.push({ id, ...(await sendGift(id).catch((e) => ({ status: "error", failure: String(e) }))) });
  return out;
}

/** Turns this year's occasions into scheduled gifts once their day is within a week. */
export async function scheduleOccasions() {
  const rows = await db()`
    select o.* from occasions o
    where o.active and make_date(extract(year from now())::int, o.month, least(o.day, 28)) between current_date and current_date + 7
      and not exists (select 1 from gifts g where g.occasion_id = o.id and g.due_at >= date_trunc('year', now()))`;
  for (const o of rows) {
    const due = new Date(Date.UTC(new Date().getUTCFullYear(), o.month - 1, o.day, 8));
    await scheduleGift(o.giver_id, o.person_id, BigInt(o.amount_units), due, o.message, o.id).catch(async (e) => event(null, "occasion_skipped", { occasion: o.id, reason: String(e.message ?? e) }));
  }
  return rows.length;
}

/** Returns every gift past its window to the giver. Anyone may call refund; the agent pays the gas. */
export async function returnExpired() {
  const contract = giftsContract();
  const rows = await db()`select id, chain_id from gifts where status = 'waiting' and expires_at <= now() limit 25`;
  const out = [];
  for (const r of rows) {
    try {
      const { hash } = await withAgentWallet(() => sendTagged({ to: contract, data: encodeFunctionData({ abi: giftsAbi, functionName: "refund", args: [r.chain_id] }), purpose: "return" }));
      await db()`update gifts set status = 'returned', settled_tx = ${hash}, secret_enc = null where id = ${r.id}`;
      await event(r.id, "returned", { tx: hash });
      out.push({ id: r.id, tx: hash });
    } catch (e) {
      out.push({ id: r.id, error: String(e) });
    }
  }
  return out;
}

/** The link again, while the gift is unclaimed. Only for the giver who sent it. */
export async function linkFor(giverId: string, giftId: string) {
  const [g] = await db()`select chain_id, secret_enc, status from gifts where id = ${giftId} and giver_id = ${giverId}`;
  if (!g || g.status !== "waiting" || !g.secret_enc) throw new HttpError(404, "no_link");
  return giftLink(origin(), g.chain_id, open(g.secret_enc) as Hex);
}
