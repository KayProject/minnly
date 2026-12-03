import "server-only";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { db } from "../db/client";
import { token } from "./secret";

const COOKIE = "minnly_session";
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

/** Starts a signed-in session for a giver; the cookie holds a random token, the table its hash. */
export async function signIn(giverId: string) {
  const t = token();
  await db()`insert into sessions (token_hash, giver_id, expires_at) values (${hash(t)}, ${giverId}, now() + interval '30 days')`;
  (await cookies()).set(COOKIE, t, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400 });
}

export async function signOut() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db()`delete from sessions where token_hash = ${hash(t)}`;
  jar.delete(COOKIE);
}

export type Giver = { id: string; budget_wallet: string; display_name: string; age_ok: boolean };

export async function currentGiver(): Promise<Giver | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const rows = await db()<Giver[]>`
    select g.id, g.budget_wallet, g.display_name, g.age_ok from sessions s join givers g on g.id = s.giver_id
    where s.token_hash = ${hash(t)} and s.expires_at > now()`;
  return rows[0] ?? null;
}

export async function requireGiver(): Promise<Giver> {
  const g = await currentGiver();
  if (!g) throw new HttpError(401, "signed_out");
  return g;
}

export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}
