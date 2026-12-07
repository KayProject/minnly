import type { Metadata } from "next";
import { DocShell } from "@/ui/parts/DocShell";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default function Page() {
  return (
    <DocShell>
        <h1>Privacy policy</h1>
        <p className="when">Last updated 5 December 2026. Operator: Namite Studio (remote).</p>
        <h2>What we keep</h2>
        <ul>
          <li>Your budget wallet address and the display name you choose.</li>
          <li>The names you add to your gift list, your occasions, gift amounts and messages.</li>
          <li>The email address and WhatsApp number you add for someone, so Minnly can send them their gift on the day, never before. If that person stops Minnly&apos;s emails, we keep only a coded form of their address, so we know not to email it again.</li>
          <li>For each claim: the receiving wallet address, the choice made and the transactions.</li>
          <li>When you sign in, the time you did. Your fingerprint or face never leaves your device: your phone signs a one-time code, and we check that signature against your budget wallet on Celo.</li>
        </ul>
        <h2>What is public</h2>
        <p>Transactions on Celo are public by design: wallet addresses, amounts and times can be seen by anyone. Messages and names are not written to the chain.</p>
        <h2>Who we share with</h2>
        <p>Requests you type or say to describe a gift are read by a language model provider (Groq) to fill in the form; nothing is signed or sent by it. A spoken request is turned into text by Groq and the recording is not kept. Gift emails are sent through Resend and gift WhatsApp messages through Meta&apos;s WhatsApp Business Platform; each handles the contact, the names and the gift link only to deliver that message. Prices come from Textile FX and Uniswap. We do not sell data and run no advertising or session-replay tools.</p>
        <h2>Your choices</h2>
        <p>You can remove people and occasions at any time and switch the agent off. To delete your records, ask through the project page; onchain records cannot be deleted by anyone.</p>
    </DocShell>
  );
}
