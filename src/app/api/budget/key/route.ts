import { cookies } from "next/headers";
import { HttpError } from "@/lib/server/auth";
import { issueSetupKey } from "@/lib/server/budget";
import { caller, limit } from "@/lib/server/guard";
import { json, route } from "@/lib/server/http";

// A fresh session key for one setup, only after the age check passed in this browser.
export const POST = route(async () => {
  if ((await cookies()).get("minnly_age")?.value !== "ok") throw new HttpError(403, "age_check");
  await limit(`setup:${await caller()}`, 10, 3600);
  return json(await issueSetupKey());
});
