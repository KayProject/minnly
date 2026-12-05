import { caller, limit } from "@/lib/server/guard";
import { json, route } from "@/lib/server/http";
import { issueChallenge } from "@/lib/server/signin";

export const POST = route(async () => {
  await limit(`signin:${await caller()}`, 30, 600);
  return json(await issueChallenge());
});
