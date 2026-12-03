import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db/client";
import { isAdult } from "@/lib/age";
import { HttpError } from "@/lib/server/auth";
import { body, json, route } from "@/lib/server/http";
import { caller, limit } from "@/lib/server/guard";

// Neutral age screen. A failed check is remembered for this browser, so changing the date does not get through.
export const POST = route(async (req: Request) => {
  await limit(`age:${await caller()}`, 10, 3600);
  const { dob } = await body<{ dob: string }>(req);
  const jar = await cookies();
  let b = jar.get("minnly_b")?.value;
  if (!b) {
    b = randomBytes(16).toString("hex");
    jar.set("minnly_b", b, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 365 * 86400 });
  }
  const h = createHash("sha256").update(b).digest("hex");
  const [blocked] = await db()`select 1 from age_blocks where browser_hash = ${h}`;
  if (blocked) return json({ ok: false });
  const adult = isAdult(String(dob ?? ""));
  if (adult === null) throw new HttpError(400, "bad_date");
  if (!adult) {
    await db()`insert into age_blocks (browser_hash) values (${h}) on conflict do nothing`;
    return json({ ok: false });
  }
  jar.set("minnly_age", "ok", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 3600 });
  return json({ ok: true });
});
