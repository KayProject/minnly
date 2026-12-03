import "server-only";
import { db } from "../db/client";

/**
 * Runs `fn` while holding the agent wallet's lock, across every server instance. Sends from the
 * agent wallet share one nonce sequence, and a currency claim forwards the balance change it
 * caused, so two of them must never overlap. The lock is transaction-scoped, which also holds
 * through a connection pooler.
 */
export async function withAgentWallet<T>(fn: () => Promise<T>): Promise<T> {
  let out: T;
  await db().begin(async (tx) => {
    await tx`set local lock_timeout = '90s'`;
    await tx`select pg_advisory_xact_lock(hashtext('minnly-agent-wallet'))`;
    out = await fn();
  });
  return out!;
}
