import type { Metadata } from "next";
import { PillLink } from "@/ui/kit/PillButton";
import { Topbar } from "@/ui/parts/Topbar";
import { GiftPanel } from "@/ui/parts/GiftPanel";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const CHOICES = [
  ["Their own money", "Naira, rupiah, reais, pesos: converted the moment they choose it."],
  ["Gold", "A slice of real gold, held in their own wallet."],
  ["Dollars", "Kept as dollars, ready for whatever comes next."],
  ["Crypto", "Sent to any wallet or exchange they already use."],
  ["Pass it on", "Turned into a gift for someone else, message and all."],
];

export default function Home() {
  return (
    <>
      <Topbar right={<PillLink href="/app" variant="ghost" chip={false}>Sign in</PillLink>} />
      <main className="wrap stack-lg">
        <section className="stack" style={{ paddingTop: 24 }}>
          <h1 className="display" style={{ fontSize: "clamp(2.25rem, 9vw, 3.5rem)" }}>
            The gift is theirs.<br /><span style={{ color: "var(--accent-text)" }}>So is the choice.</span>
          </h1>
          <p className="title3 muted" style={{ fontWeight: 400, lineHeight: 1.4, maxWidth: "36ch" }}>
            Set a gifting budget once. Minnly sends every birthday, wedding and Christmas gift on the day, and the person receiving it decides what it becomes.
          </p>
          <div className="row">
            <PillLink href="/start">Start a budget</PillLink>
          </div>
        </section>

        <GiftPanel amount="20" from="Mum" message="Happy birthday, Tolu. Get something that lasts." note="SENT ON 14 MARCH" />

        <section className="stack">
          <h2 className="title2">You set it up once</h2>
          <ol className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            <li className="item"><span><strong>Put USDT in a budget wallet that stays yours</strong><span className="sub">Face ID or Touch ID, no seed phrase. Set how much a month and until when.</span></span></li>
            <li className="item"><span><strong>Tell Minnly who and when</strong><span className="sub">&ldquo;Mum&apos;s birthday 14 March, $25.&rdquo; &ldquo;Send Tolu $20 on Friday.&rdquo;</span></span></li>
            <li className="item"><span><strong>On the day, the gift goes out</strong><span className="sub">You get a link with your message to send them. Minnly can never spend past your limit.</span></span></li>
          </ol>
        </section>

        <section className="stack">
          <h2 className="title2">They choose what it becomes</h2>
          <ul className="list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {CHOICES.map(([t, s]) => (
              <li className="item" key={t}><span><strong>{t}</strong><span className="sub">{s}</span></span></li>
            ))}
          </ul>
          <p className="muted">Nothing expires on them. A gift nobody opens comes back to you in full after 60 days.</p>
        </section>

        <section className="panel night stack" style={{ paddingBottom: 64 }}>
          <h2 className="display" style={{ fontSize: "var(--t-title1)" }}>Never miss a day again</h2>
          <p style={{ margin: 0, maxWidth: "36ch" }}>Free while we launch. Switch the agent off any time with one tap.</p>
          <div className="row"><PillLink href="/start" style={{ ["--pill-bg" as string]: "#fff", ["--pill-fg" as string]: "#121212" }}>Start a budget</PillLink></div>
          <div className="ramp grey" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        </section>
      </main>
    </>
  );
}
