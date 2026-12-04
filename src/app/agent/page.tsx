import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { DocShell } from "@/ui/parts/DocShell";
import { Details } from "@/ui/app/Sheet";
import { ATTRIBUTION_TAG, ERC8004_IDENTITY } from "@/lib/chain/constants";
import { db } from "@/lib/db/client";

export const metadata: Metadata = { title: "The agent", description: "Minnly's agent wallet, contract, identity and what it pays for.", alternates: { canonical: "/agent" } };

const scan = (a: string) => `https://celoscan.io/address/${a}`;
const short = (v: string) => (/^0x[0-9a-fA-F]{40}$/.test(v) ? `${v.slice(0, 6)}…${v.slice(-4)}` : v);

export default function Agent() {
  return (
    <DocShell fit>
      <Suspense fallback={<p className="when">Loading the agent…</p>}>
        <AgentBody />
      </Suspense>
    </DocShell>
  );
}

async function AgentBody() {
  await connection();
  const agent = process.env.AGENT_ADDRESS ?? "";
  const contract = process.env.GIFTS_CONTRACT ?? "";
  let stats = { gifts: 0, claimed: 0, paid: 0 };
  try {
    const [r] = await db()`
      select (select count(*) from gifts where create_tx is not null)::int as gifts,
             (select count(*) from gifts where status = 'claimed')::int as claimed,
             (select count(*) from buy_calls where paid)::int as paid`;
    stats = r as typeof stats;
  } catch {}
  const rows: [string, string, string | null][] = [
    ["Agent wallet", agent, agent ? scan(agent) : null],
    ["Gift contract", contract || "Deploying", contract ? scan(contract) : null],
    ["Identity (ERC-8004)", process.env.AGENT_ID ? `Agent #${process.env.AGENT_ID}` : "Registering", `https://8004scan.io`],
    ["Identity registry", ERC8004_IDENTITY, scan(ERC8004_IDENTITY)],
    ["Self Agent ID", process.env.SELF_AGENT_ID ? "Verified: a real person stands behind this agent" : "Pending", null],
    ["Attribution tag", ATTRIBUTION_TAG, null],
  ];
  return (
    <>
      <h1>The agent</h1>
      <p className="lede">Everything Minnly&apos;s agent does is public on Celo. These are its addresses, and the only wallets the Minnly team controls.</p>
      <ul className="doc-rows is-tight">
        {rows.map(([k, v, href]) => (
          <li key={k}><span>{k}</span><span>{href ? <a href={href} title={v}>{short(v)}</a> : short(v)}</span></li>
        ))}
      </ul>
      <div className="doc-stat">
        <strong>{stats.gifts} gifts, <em>{stats.claimed} opened</em></strong>
        <span>{stats.paid} paid reads of Celo data bought over x402. <a href="/api/agent/spend">See the log</a></span>
      </div>
      <Details label="What the agent can and can't do" title="What the agent can and can't do">
        <ul className="doc-sheet-list">
          <li>It can create a gift from a giver&apos;s budget, up to their monthly limit and before their end date. Celo enforces both.</li>
          <li>It can&apos;t move a gift once created. Only the person holding the link can claim it, or it goes back to the giver after 60 days.</li>
          <li>It pays the network fee on claims and returns, so recipients never need CELO.</li>
          <li>For local currency, it converts on Textile FX and passes the result straight to the recipient in the same flow.</li>
        </ul>
      </Details>
    </>
  );
}
