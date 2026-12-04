import { issueSetupKey } from "@/lib/server/budget";
import { caller, limit } from "@/lib/server/guard";
import { json, route } from "@/lib/server/http";

// A fresh session key for one setup, tied to this browser.
export const POST = route(async () => {
  await limit(`setup:${await caller()}`, 10, 3600);
  return json(await issueSetupKey());
});
