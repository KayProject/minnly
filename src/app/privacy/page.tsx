import type { Metadata } from "next";
import { Topbar } from "@/ui/parts/Topbar";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default function Page() {
  return (
    <>
      <Topbar />
      <main className="wrap prose stack">
        <h1 className="title2">Privacy policy</h1>
        <p className="foot">Last updated 3 December 2026. Operator: Namite Studio (remote).</p>
        <h2 className="title3">What we keep</h2>
        <ul>
          <li>Your budget wallet address and the display name you choose.</li>
          <li>The names you add to your gift list, your occasions, gift amounts and messages.</li>
          <li>Whether you passed the age check. Your date of birth is never stored.</li>
          <li>For each claim: the receiving wallet address, the choice made and the transactions.</li>
        </ul>
        <h2 className="title3">What is public</h2>
        <p>Transactions on Celo are public by design: wallet addresses, amounts and times can be seen by anyone. Messages and names are not written to the chain.</p>
        <h2 className="title3">Who we share with</h2>
        <p>Requests you type to describe a gift are read by a language model provider (Groq) to fill in the form; nothing is signed or sent by it. Prices come from Textile FX and Uniswap. We do not sell data and run no advertising or session-replay tools.</p>
        <h2 className="title3">Your choices</h2>
        <p>You can remove people and occasions at any time and switch the agent off. To delete your records, ask through the project page; onchain records cannot be deleted by anyone.</p>
      </main>
    </>
  );
}
