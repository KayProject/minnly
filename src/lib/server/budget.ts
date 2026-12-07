import "server-only";
import type { SerializedSession } from "@altananetwork/sdk";
import { cookies } from "next/headers";
import { isAddress, type Address } from "viem";
import { keyOnWallet, sessionPublicFor } from "../budget/keys";
import { USDT } from "../chain/constants";
import { db } from "../db/client";
import { HttpError, signIn } from "./auth";
import { event, giftsContract } from "./gifts";
import { settleSetupFee } from "./setupFee";

const SETUP_COOKIE = "minnly_setup";

/** Starts a setup: a fresh session key for this browser only. Its id stays in an httpOnly cookie. */
export async function issueSetupKey() {
  giftsContract();
  const [row] = await db()`insert into setups default values returning id`;
  (await cookies()).set(SETUP_COOKIE, row.id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/budget", maxAge: 3600 });
  return { ...sessionPublicFor(row.id), giftsContract: giftsContract() };
}

/**
 * Records a budget the giver granted in their browser. It is accepted only when the wallet onchain
 * holds the session key issued to this browser's setup: only the wallet's owner can add that key,
 * so the post cannot name someone else's wallet. The session may do nothing beyond USDT approvals
 * and gift creation.
 */
export async function registerBudget(input: { session: SerializedSession; grantTx: string | null; feeTx?: string | null }) {
  const jar = await cookies();
  const setupId = jar.get(SETUP_COOKIE)?.value;
  if (!setupId || !/^[0-9a-f-]{36}$/.test(setupId)) throw new HttpError(400, "no_setup");
  const [setup] = await db()`select id from setups where id = ${setupId} and used_at is null and created_at > now() - interval '1 hour'`;
  if (!setup) throw new HttpError(400, "no_setup");

  const s = input.session;
  if (!s || !isAddress(s.walletAddress) || typeof s.publicKey !== "string") throw new HttpError(400, "bad_session");
  const key = sessionPublicFor(setupId);
  if (s.publicKey.toLowerCase() !== key.publicKey.toLowerCase()) throw new HttpError(400, "wrong_session_key");

  const contract = giftsContract().toLowerCase();
  const calls = (s.permissions.calls ?? []) as readonly { to?: string; signature?: string }[];
  const allowed = calls.every((c) => (c.to?.toLowerCase() === USDT.toLowerCase() && c.signature === "approve(address,uint256)") || (c.to?.toLowerCase() === contract && c.signature === "create(bytes32,address,uint96,uint40)"));
  if (!calls.length || !allowed) throw new HttpError(400, "session_too_broad");
  const spend = (s.permissions.spend ?? []).find((x) => x.token?.toLowerCase() === USDT.toLowerCase());
  if (!spend || !/^\d+$/.test(spend.limit)) throw new HttpError(400, "no_cap");

  let onchain = await keyOnWallet(s.walletAddress, key.address);
  for (let i = 0; !onchain && i < 4; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    onchain = await keyOnWallet(s.walletAddress, key.address);
  }
  if (!onchain || onchain.isSuperAdmin || onchain.expiry <= Date.now() / 1000) throw new HttpError(400, "grant_not_onchain");
  await settleSetupFee(s.walletAddress, input.feeTx);

  const sql = db();
  const giverId = await sql.begin(async (tx) => {
    const used = await tx`update setups set used_at = now() where id = ${setupId} and used_at is null returning id`;
    if (!used.length) throw new HttpError(400, "no_setup");
    const [g] = await tx`
      insert into givers (budget_wallet, display_name) values (${s.walletAddress.toLowerCase()}, '')
      on conflict (budget_wallet) do update set budget_wallet = excluded.budget_wallet
      returning id`;
    await tx`
      insert into budgets (giver_id, session_json, key_id, cap_units, period, expires_at, grant_tx)
      values (${g.id}, ${tx.json(s as never)}, ${setupId}, ${spend.limit}, ${spend.period}, to_timestamp(${onchain!.expiry}), ${input.grantTx})
      on conflict (giver_id) do update set session_json = excluded.session_json, key_id = excluded.key_id, cap_units = excluded.cap_units,
        period = excluded.period, expires_at = excluded.expires_at, grant_tx = excluded.grant_tx, revoked_at = null`;
    return g.id as string;
  });
  jar.delete(SETUP_COOKIE);
  await event(null, "budget_granted", { giver: giverId, cap: spend.limit, expiry: onchain.expiry });
  await signIn(giverId);
  return { giverId };
}

/** Records a revoke only once Minnly's key is gone from the giver's wallet on Celo. */
export async function markRevoked(giverId: string, tx: unknown) {
  if (tx !== null && !(typeof tx === "string" && /^0x[0-9a-fA-F]{64}$/.test(tx))) throw new HttpError(400, "bad_tx");
  const [b] = await db()`select g.budget_wallet, b.key_id from budgets b join givers g on g.id = b.giver_id where b.giver_id = ${giverId}`;
  if (!b) throw new HttpError(400, "no_budget");
  if (b.key_id) {
    const key = sessionPublicFor(b.key_id).address;
    let live = await keyOnWallet(b.budget_wallet as Address, key);
    for (let i = 0; live && i < 4; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      live = await keyOnWallet(b.budget_wallet as Address, key);
    }
    if (live) throw new HttpError(409, "revoke_not_onchain");
  }
  await db()`update budgets set revoked_at = now() where giver_id = ${giverId}`;
  await db()`update gifts set status = 'failed', failure = 'budget_revoked' where giver_id = ${giverId} and status = 'scheduled'`;
  await event(null, "budget_revoked", { giver: giverId, tx });
}

/** Pause holds every gift in Minnly; nothing changes onchain, so turning back on is free. */
export async function setPaused(giverId: string, paused: boolean) {
  const [b] = await db()`update budgets set paused_at = ${paused ? new Date() : null} where giver_id = ${giverId} and revoked_at is null returning giver_id`;
  if (!b) throw new HttpError(400, "no_budget");
  await event(null, paused ? "budget_paused" : "budget_resumed", { giver: giverId });
}
