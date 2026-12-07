import { retryBank, type BankDetails } from "@/lib/server/bankPayout";
import { caller, clientIp, limit } from "@/lib/server/guard";
import { body, json, route } from "@/lib/server/http";

export const maxDuration = 300;

// New bank details for a payout that came back.
export const POST = route(async (req: Request, ctx: RouteContext<"/api/claim/[id]/bank/retry">) => {
  const id = (await ctx.params).id;
  await limit(`claim:${await caller()}`, 10, 600);
  await limit(`claim-gift:${id}`, 5, 600);
  const b = await body<{ proof: string; bank: BankDetails }>(req);
  return json(await retryBank(id, b.proof, b.bank, await clientIp()));
});
