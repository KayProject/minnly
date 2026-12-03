import { cookies } from "next/headers";
import type { SerializedSession } from "@altananetwork/sdk";
import { registerBudget } from "@/lib/server/budget";
import { body, json, route } from "@/lib/server/http";

export const POST = route(async (req: Request) => {
  const b = await body<{ displayName: string; session: SerializedSession; grantTx: string | null }>(req);
  const ageOk = (await cookies()).get("minnly_age")?.value === "ok";
  return json(await registerBudget({ ...b, ageOk }));
});
