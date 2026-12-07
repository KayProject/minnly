import "server-only";
import { encodeFunctionData, isAddress, isHex, recoverMessageAddress, recoverTypedDataAddress, type Address, type Hex } from "viem";
import { sendTagged } from "../chain/agent";
import { CHAIN_ID, CORRIDORS, SWAP_TOKENS, USDT, type Corridor, type SwapToken } from "../chain/constants";
import { giftsAbi } from "../gifts/abi";
import { claimDomain, claimMessage, claimTypes, openText, Route, type ClaimMessage } from "../gifts/claimKey";
import { submitClaim, type ClaimRequest } from "../gifts/claim";
import { quoteCurrency, quoteSwap } from "../gifts/quote";
import { minOut } from "../gifts/split";
import { publicClient } from "../chain/read";
import { db } from "../db/client";
import { HttpError } from "./auth";
import { event, giftsContract } from "./gifts";
import { cached } from "./guard";
import { withAgentWallet } from "./agentLock";
import { agentAccount } from "../chain/agent";
import { payoutView, type PayoutView } from "./bankPayout";

export type GiftView = {
  id: Hex;
  amountUnits: string;
  message: string | null;
  from: string;
  status: "waiting" | "claimed" | "returned" | "scheduled" | "sending" | "failed" | "passed";
  expiresAt: string | null;
  claim: { route: string; token: string; txs: string[] } | null;
  payout?: PayoutView | null;
};

/**
 * Gift ids are public onchain, so a gift opens only with a signature from its claim key, which
 * lives in the link alone. Without it nothing is returned: no name, no message, no amount.
 */
export async function openGift(id: string, proof: unknown): Promise<GiftView> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(id) || typeof proof !== "string" || !isHex(proof) || proof.length !== 132) throw new HttpError(403, "wrong_link");
  const [g] = await db()`select claim_key from gifts where chain_id = ${id}`;
  if (!g?.claim_key) throw new HttpError(403, "wrong_link");
  let signer: string;
  try {
    signer = await recoverMessageAddress({ message: openText(id as Hex), signature: proof as Hex });
  } catch {
    throw new HttpError(403, "wrong_link");
  }
  if (signer.toLowerCase() !== String(g.claim_key).toLowerCase()) throw new HttpError(403, "wrong_link");
  return (await giftView(id))!;
}

async function giftView(id: string): Promise<GiftView | null> {
  const [g] = await db()`
    select g.id as gift_id, g.chain_id, g.amount_units::text, g.message, g.status, g.expires_at,
           coalesce(nullif(g.from_name, ''), nullif(v.display_name, ''), 'Someone') as from_name,
           c.route, c.token, c.txs
    from gifts g join givers v on v.id = g.giver_id left join claims c on c.gift_id = g.id
    where g.chain_id = ${id}`;
  if (!g) return null;
  return {
    id: g.chain_id,
    amountUnits: g.amount_units,
    message: g.message,
    from: g.from_name,
    status: g.status,
    expiresAt: g.expires_at ? new Date(g.expires_at).toISOString() : null,
    claim: g.route ? { route: g.route, token: g.token, txs: g.txs } : null,
    payout: g.route === "bank" ? await payoutView(g.gift_id) : null,
  };
}

export type Choice =
  | { route: "currency"; corridor: Corridor }
  | { route: "gold" }
  | { route: "dollars" }
  | { route: "crypto"; token: Exclude<SwapToken, "XAUT0"> | "USDT" };

/** A live quote for one choice: what arrives, and the exact terms the recipient will sign. */
export async function quote(id: string, choice: Choice, proof: unknown) {
  const v = await openGift(id, proof);
  if (v.status !== "waiting") throw new HttpError(404, "not_claimable");
  const c = choice as Record<string, unknown>;
  const valid =
    c.route === "gold" || c.route === "dollars" ||
    (c.route === "currency" && typeof c.corridor === "string" && Object.hasOwn(CORRIDORS, c.corridor)) ||
    (c.route === "crypto" && (c.token === "USDT" || c.token === "USDC" || c.token === "CELO"));
  if (!valid) throw new HttpError(400, "bad_choice");
  const key = `${id}:${String(c.route)}:${String(c.corridor ?? c.token ?? "")}`;
  return cached(key, 20, () => quoteFor(v, choice));
}

async function quoteFor(v: GiftView, choice: Choice) {
  if (!v || v.status !== "waiting") throw new HttpError(404, "not_claimable");
  const amount = BigInt(v.amountUnits);
  const validUntil = new Date(Date.now() + 30_000).toISOString();

  if (choice.route === "dollars" || (choice.route === "crypto" && choice.token === "USDT")) {
    return { validUntil, receive: [{ token: "USDT", units: amount.toString(), decimals: 6 }], terms: { route: Route.Direct } };
  }
  if (choice.route === "gold" || choice.route === "crypto") {
    const token: SwapToken = choice.route === "gold" ? "XAUT0" : (choice.token as SwapToken);
    const q = await quoteSwap(publicClient(), token, amount);
    if (!q) throw new HttpError(409, "no_quote");
    const floor = minOut(q.amountOut);
    return {
      validUntil,
      receive: [{ token, units: q.amountOut.toString(), decimals: SWAP_TOKENS[token].decimals }],
      terms: { route: Route.Swap, tokenOut: SWAP_TOKENS[token].address, fee: q.fee, minOut: floor.toString() },
    };
  }
  const q = await quoteCurrency(choice.corridor, amount);
  const receive = [];
  if (q.localUnits > 0n) receive.push({ token: choice.corridor, units: q.localOut.toString(), decimals: CORRIDORS[choice.corridor].decimals });
  if (q.dollarUnits > 0n) receive.push({ token: "USDT", units: q.dollarUnits.toString(), decimals: 6 });
  if (q.localUnits === 0n) return { validUntil, receive, terms: { route: Route.Direct }, note: "no_depth" };
  return { validUntil, receive, terms: { route: Route.Split, localAmount: q.localUnits.toString() } };
}

/** Checks the link-key signature against the stored claim key before spending any gas. */
export async function checkSignature(id: Hex, m: ClaimMessage, sig: Hex) {
  const [g] = await db()`select claim_key from gifts where chain_id = ${id} and status = 'waiting'`;
  if (!g) throw new HttpError(404, "not_claimable");
  const signer = await recoverTypedDataAddress({ domain: claimDomain(giftsContract(), CHAIN_ID), types: claimTypes, primaryType: "Claim", message: claimMessage(m), signature: sig });
  if (signer.toLowerCase() !== String(g.claim_key).toLowerCase()) throw new HttpError(403, "bad_signature");
}

export type ClaimBody = {
  id: Hex;
  to: Address;
  sig: Hex;
  choice: Choice;
  terms: { route: Route; tokenOut?: Address; fee?: number; minOut?: string; localAmount?: string };
};

/** Addresses a gift must never be claimed to: they cannot spend it, or it would loop back. */
function unsafeRecipient(to: string) {
  const t = to.toLowerCase();
  return (
    /^0x0{40}$/.test(t) ||
    t === giftsContract().toLowerCase() ||
    t === agentAccount().address.toLowerCase() ||
    t === USDT.toLowerCase() ||
    Object.values(SWAP_TOKENS).some((x) => x.address.toLowerCase() === t) ||
    Object.values(CORRIDORS).some((x) => x.address.toLowerCase() === t)
  );
}

export async function claim(body: ClaimBody) {
  if (!body || typeof body.to !== "string" || !isAddress(body.to)) throw new HttpError(400, "bad_address");
  if (unsafeRecipient(body.to)) throw new HttpError(400, "unsafe_address");
  if (!body.terms || !body.choice || typeof body.sig !== "string") throw new HttpError(400, "bad_claim");
  if (body.choice.route === "currency" && !Object.hasOwn(CORRIDORS, body.choice.corridor)) throw new HttpError(400, "bad_choice");
  const m: ClaimMessage = {
    id: body.id,
    route: body.terms.route,
    to: body.to,
    tokenOut: body.terms.tokenOut,
    fee: body.terms.fee,
    minOut: body.terms.minOut ? BigInt(body.terms.minOut) : undefined,
    localAmount: body.terms.localAmount ? BigInt(body.terms.localAmount) : undefined,
  };
  await checkSignature(body.id, m, body.sig);

  let req: ClaimRequest;
  let token: string;
  if (m.route === Route.Direct) {
    req = { route: "dollars", id: body.id, to: body.to, sig: body.sig };
    token = "USDT";
  } else if (m.route === Route.Swap) {
    const sym = (Object.keys(SWAP_TOKENS) as SwapToken[]).find((k) => SWAP_TOKENS[k].address.toLowerCase() === m.tokenOut?.toLowerCase());
    if (!sym) throw new HttpError(400, "bad_token");
    req = { route: sym === "XAUT0" ? "gold" : "crypto", id: body.id, to: body.to, token: sym, fee: m.fee ?? 0, minOut: m.minOut ?? 0n, sig: body.sig };
    token = sym;
  } else if (m.route === Route.Split && body.choice.route === "currency") {
    req = { route: "currency", id: body.id, to: body.to, corridor: body.choice.corridor, localUnits: m.localAmount ?? 0n, sig: body.sig };
    token = body.choice.corridor;
  } else throw new HttpError(400, "bad_route");

  const [g] = await db()`select id from gifts where chain_id = ${body.id}`;
  const out = await withAgentWallet(() => submitClaim(giftsContract(), req));
  const routeName = body.choice.route;
  await db()`
    insert into claims (gift_id, recipient, route, token, quote_json, local_units, usd_units, out_units, txs)
    values (${g.id}, ${body.to}, ${routeName}, ${token}, ${db().json(JSON.parse(JSON.stringify(body.terms)))},
            ${m.localAmount?.toString() ?? "0"}, ${"0"}, ${out.amount?.toString() ?? null}, ${out.txs})
    on conflict (gift_id) do nothing`;
  await db()`update gifts set status = 'claimed', settled_tx = ${out.txs[0] ?? null}, secret_enc = null where id = ${g.id}`;
  await event(g.id, "claimed", { route: routeName, token, txs: out.txs, note: out.note ?? null });
  return out;
}

/** Hands the gift to someone else: the recipient's browser made a new key and signed the hand-over. */
export async function pass(id: Hex, newClaimKey: Address, sig: Hex, name: string | null) {
  if (!isAddress(newClaimKey)) throw new HttpError(400, "bad_key");
  await checkSignature(id, { id, route: Route.Pass, newClaimKey }, sig);
  if (!isAddress(newClaimKey)) throw new HttpError(400, "bad_key");
  const { hash } = await withAgentWallet(() => sendTagged({ to: giftsContract(), data: encodeFunctionData({ abi: giftsAbi, functionName: "pass", args: [id, newClaimKey, sig] }), purpose: "pass" }));
  const [g] = await db()`update gifts set claim_key = ${newClaimKey}, secret_enc = null where chain_id = ${id} returning id`;
  await event(g.id, "passed", { to: name, tx: hash });
  return { tx: hash };
}
