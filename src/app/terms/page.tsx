import type { Metadata } from "next";
import { Topbar } from "@/ui/parts/Topbar";

export const metadata: Metadata = { title: "Terms of use", alternates: { canonical: "/terms" } };

export default function Page() {
  return (
    <>
      <Topbar />
      <main className="wrap prose stack">
        <h1 className="title2">Terms of use</h1>
        <p className="foot">Last updated 3 December 2026. Operator: Namite Studio (remote).</p>
        <h2 className="title3">What Minnly is</h2>
        <p>Minnly is software that sends gifts in USDT on the Celo network from a budget wallet you control, and lets the person receiving a gift choose what it becomes. Minnly is not a bank, does not hold your budget, and does not offer investment advice. Gold, local-currency and crypto choices are conversions at live market prices.</p>
        <h2 className="title3">Who can use it</h2>
        <p>You must be 18 or older to set up a budget. Recipients do not need an account.</p>
        <h2 className="title3">Your budget</h2>
        <p>Your budget wallet is yours. You set a monthly limit and an end date, and Celo enforces them. You can switch the agent off at any time in one step; your USDT stays in your wallet.</p>
        <h2 className="title3">Gifts</h2>
        <p>A gift is held by a public contract until the person with its link claims it. A gift nobody claims within 60 days returns to your budget wallet in full. Anyone holding a gift link can claim it, so send links privately.</p>
        <h2 className="title3">Prices and conversions</h2>
        <p>Quotes come from Textile FX and Uniswap and can move. The recipient sees the amount before confirming. When not enough of a currency is on offer, part of a gift arrives as USDT.</p>
        <h2 className="title3">Fees</h2>
        <p>Minnly is free while it launches. If a fee is introduced, it will be shown before you confirm any gift.</p>
        <h2 className="title3">Things outside our control</h2>
        <p>Blockchains, wallets, exchanges and liquidity providers can fail or change. Minnly is provided as is, without warranties, to the extent the law allows.</p>
        <h2 className="title3">Contact</h2>
        <p>Questions: through the project page at github.com/KayProject/minnly.</p>
      </main>
    </>
  );
}
