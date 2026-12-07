import type { Hex } from "viem";
import { claimToBank, type BankDetails } from "@/lib/server/bankPayout";
import { caller, clientIp, limit } from "@/lib/server/guard";
import { body, json, route } from "@/lib/server/http";
import { claim, type ClaimBody } from "@/lib/server/recipient";

export const maxDuration = 300;

export const POST = route(async (req: Request, ctx: RouteContext<"/api/claim/[id]">) => {
  const id = (await ctx.params).id;
  await limit(`claim:${await caller()}`, 10, 600);
  await limit(`claim-gift:${id}`, 5, 600);
  const b = await body<ClaimBody & { bank?: BankDetails }>(req);
  if ((b.choice as { route?: string } | undefined)?.route === "bank") return json(await claimToBank(id as Hex, b.sig, b.bank as BankDetails, await clientIp()));
  return json(await claim({ ...b, id: id as ClaimBody["id"] }));
});
