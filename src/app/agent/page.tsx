import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { Topbar } from "@/ui/parts/Topbar";
import { ATTRIBUTION_TAG, ERC8004_IDENTITY } from "@/lib/chain/constants";
import { db } from "@/lib/db/client";

export const metadata: Metadata = { title: "The agent", description: "Minnly's agent wallet, contract, identity and what it pays for.", alternates: { canonical: "/agent" } };

const scan = (a: string) => `https://celoscan.io/address/${a}`;

export default function Agent() {
  return (
    <>
      <Topbar />
      <Suspense fallback={<main className="wrap"><p className="muted">Loading the agent…</p></main>}>
        <AgentBody />
      </Suspense>
    </>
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
      <main className="wrap stack-lg">
        <h1 className="display" style={{ fontSize: "var(--t-title1)" }}>The agent</h1>
        <p className="muted">Everything Minnly&apos;s agent does is public on Celo. These are its addresses, and the only wallets the Minnly team controls.</p>
        <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {rows.map(([k, v, href]) => (
            <li className="item" key={k}>
              <span style={{ minWidth: 0 }}><strong>{k}</strong><span className="sub" style={{ wordBreak: "break-all" }}>{href ? <a href={href}>{v}</a> : v}</span></span>
            </li>
          ))}
        </ul>
        <section className="panel night stack" style={{ paddingBottom: 64 }}>
          <p className="meta" style={{ margin: 0 }}>SO FAR</p>
          <p className="display" style={{ fontSize: "var(--t-title1)", margin: 0 }}>{stats.gifts} gifts · {stats.claimed} opened</p>
          <p style={{ margin: 0 }}>{stats.paid} paid reads of Celo bought on buy over x402. <a href="/api/agent/spend" style={{ color: "#fff" }}>See the log</a></p>
          <div className="ramp grey" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        </section>
        <section className="stack">
          <h2 className="title2">What the agent can and can&apos;t do</h2>
          <ul className="prose">
            <li>It can create a gift from a giver&apos;s budget, up to their monthly limit and before their end date. Celo enforces both.</li>
            <li>It can&apos;t move a gift once created. Only the person holding the link can claim it, or it goes back to the giver after 60 days.</li>
            <li>It pays the network fee on claims and returns, so recipients never need CELO.</li>
            <li>For local currency, it converts on Textile FX and passes the result straight to the recipient in the same flow.</li>
          </ul>
        </section>
      </main>
  );
}
