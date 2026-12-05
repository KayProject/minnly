import "server-only";
import { createHash } from "node:crypto";
import { adminPasskeys } from "../budget/keys";
import { AssertionError, readAssertion, signedBy, type Assertion } from "../budget/assertion";
import { db } from "../db/client";
import { HttpError, signIn } from "./auth";
import { event } from "./gifts";
import { token } from "./secret";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

/** A one-time challenge for the passkey to sign; good for five minutes. */
export async function issueChallenge() {
  const challenge = token(32);
  await db()`insert into signin_challenges (challenge_hash, expires_at) values (${hash(challenge)}, now() + interval '5 minutes')`;
  if (Math.random() < 0.05) await db()`delete from signin_challenges where expires_at < now()`;
  return { challenge };
}

/**
 * Signs a giver in on any device. The passkey names its wallet, and the signature must come from
 * the admin passkey that wallet holds onchain, over a challenge this server issued and has not
 * seen answered. Nothing about the passkey is stored here.
 */
export async function passkeySignIn(req: Request, a: Assertion) {
  const origin = req.headers.get("origin") ?? "";
  let read: ReturnType<typeof readAssertion>;
  try {
    read = readAssertion(a, { origin, rpId: new URL(origin).hostname });
  } catch (e) {
    throw new HttpError(400, e instanceof AssertionError ? e.message : "bad_assertion");
  }

  const used = await db()`delete from signin_challenges where challenge_hash = ${hash(read.challenge)} and expires_at > now() returning 1`;
  if (!used.length) throw new HttpError(400, "challenge_expired");

  const [giver] = await db()<{ id: string }[]>`select id from givers where lower(budget_wallet) = ${read.wallet.toLowerCase()}`;
  if (!giver) throw new HttpError(404, "no_budget");

  const keys = await adminPasskeys(read.wallet);
  if (!keys.some((k) => signedBy(a, k))) throw new HttpError(401, "not_your_passkey");

  await signIn(giver.id);
  await event(null, "signed_in", { giver: giver.id });
  return { ok: true };
}
