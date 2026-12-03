import { db } from "@/lib/db/client";
import { json, route } from "@/lib/server/http";

// Public log of what the agent paid for on buy, and why.
export const GET = route(async () => {
  const rows = await db()`select service, purpose, paid, fallback, created_at from buy_calls order by created_at desc limit 200`;
  const [t] = await db()`select count(*) filter (where paid)::int as paid, count(*)::int as total from buy_calls`;
  return json({ paidCalls: t.paid, totalCalls: t.total, recent: rows });
});
