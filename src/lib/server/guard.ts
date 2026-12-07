import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { db } from "../db/client";
import { HttpError } from "./auth";

/** The caller's IP as the platform reports it, hashed so raw addresses are never stored. */
/** The visitor's IP, for providers that require it on an order. */
export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1";
}

export async function caller() {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return createHash("sha256").update(`minnly:${ip}`).digest("hex").slice(0, 32);
}

/** Fixed-window limit. Throws 429 once `max` requests land in the same window. */
export async function limit(bucket: string, max: number, windowSeconds: number) {
  const [r] = await db()`
    insert into rate_limits (bucket, window_start, hits)
    values (${bucket}, to_timestamp(floor(extract(epoch from now()) / ${windowSeconds}) * ${windowSeconds}), 1)
    on conflict (bucket, window_start) do update set hits = rate_limits.hits + 1
    returning hits`;
  if (r.hits > max) throw new HttpError(429, "too_many_requests");
  if (Math.random() < 0.01) await db()`delete from rate_limits where window_start < now() - interval '1 day'`;
}

/** Mutating requests must come from this site, so another site cannot act with a giver's cookie. */
export async function sameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host || new URL(origin).host !== host) throw new HttpError(403, "bad_origin");
}

/** Constant-time comparison for shared secrets. */
export function secretMatches(given: string | null, expected: string | undefined) {
  if (!expected || expected.length < 16 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Reuses a recent answer for the same key, so repeated requests do not pay for new chain reads. */
export async function cached<T>(key: string, seconds: number, make: () => Promise<T>): Promise<T> {
  const [hit] = await db()`select body from quote_cache where cache_key = ${key} and expires_at > now()`;
  if (hit) return hit.body as T;
  const body = await make();
  await db()`
    insert into quote_cache (cache_key, body, expires_at) values (${key}, ${db().json(JSON.parse(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v))))}, now() + make_interval(secs => ${seconds}))
    on conflict (cache_key) do update set body = excluded.body, expires_at = excluded.expires_at`;
  if (Math.random() < 0.02) await db()`delete from quote_cache where expires_at < now()`;
  return body;
}
