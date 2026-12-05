import type { Assertion } from "@/lib/budget/assertion";
import { caller, limit } from "@/lib/server/guard";
import { body, json, route } from "@/lib/server/http";
import { passkeySignIn } from "@/lib/server/signin";

export const POST = route(async (req: Request) => {
  await limit(`signin-check:${await caller()}`, 20, 600);
  return json(await passkeySignIn(req, await body<Assertion>(req)));
});
