import "server-only";
import { erc20Abi, type Address } from "viem";
import { publicClient } from "../chain/read";
import { USDT } from "../chain/constants";
import { db } from "../db/client";

/** Everything the giver's home screen shows, including the weekly summary. */
export async function home(giverId: string) {
  const sql = db();
  const [giver] = await sql`select display_name, budget_wallet from givers where id = ${giverId}`;
  const [budget] = await sql`select cap_units::text, period, expires_at, revoked_at, paused_at, session_json from budgets where giver_id = ${giverId}`;
  const [spent] = await sql`
    select coalesce(sum(amount_units),0)::text as s from gifts
    where giver_id = ${giverId} and create_tx is not null and created_at >= date_trunc('month', now())`;
  const people = await sql`select id, name, note, from_name, email, whatsapp from people where giver_id = ${giverId} order by name`;
  const occasions = await sql`
    select o.id, o.kind, o.month, o.day, o.amount_units::text, o.message, p.name as person
    from occasions o join people p on p.id = o.person_id where o.giver_id = ${giverId} and o.active order by o.month, o.day`;
  const gifts = await sql`
    select g.id, p.name as person, g.amount_units::text, g.message, g.status, g.due_at, g.expires_at, g.create_tx, g.failure,
           c.route, c.token, g.created_at,
           (select json_object_agg(d.channel, d.status) from deliveries d where d.gift_id = g.id) as delivery,
           (select json_object_agg(e.kind, e.at) from (
              select kind, max(created_at) as at from events
              where gift_id = g.id and kind in ('sent','emailed','whatsapped','claimed','passed','returned','failed') group by kind) e) as times
    from gifts g join people p on p.id = g.person_id left join claims c on c.gift_id = g.id
    where g.giver_id = ${giverId} order by g.due_at desc limit 50`;
  const [week] = await sql`
    select
      count(*) filter (where e.kind = 'sent')::int as sent,
      count(*) filter (where e.kind = 'claimed')::int as claimed,
      count(*) filter (where e.kind = 'passed')::int as passed,
      count(*) filter (where e.kind = 'returned')::int as returned
    from events e join gifts g on g.id = e.gift_id
    where g.giver_id = ${giverId} and e.created_at > now() - interval '7 days'`;
  let balance: string | null = null;
  try {
    balance = (await publicClient().readContract({ address: USDT, abi: erc20Abi, functionName: "balanceOf", args: [giver.budget_wallet as Address] })).toString();
  } catch {}
  return {
    giver: { name: giver.display_name, wallet: giver.budget_wallet, balanceUnits: balance },
    budget: budget ? { capUnits: budget.cap_units, spentUnits: spent.s, period: budget.period, expiresAt: budget.expires_at, revokedAt: budget.revoked_at, pausedAt: budget.paused_at, session: budget.session_json } : null,
    people,
    occasions,
    gifts,
    week,
  };
}
