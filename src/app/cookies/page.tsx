import type { Metadata } from "next";
import { Topbar } from "@/ui/parts/Topbar";

export const metadata: Metadata = { title: "Cookie policy", alternates: { canonical: "/cookies" } };

export default function Page() {
  return (
    <>
      <Topbar />
      <main className="wrap prose stack">
        <h1 className="title2">Cookie policy</h1>
        <p className="foot">Last updated 3 December 2026. Operator: Namite Studio (remote).</p>
        <p>Minnly uses only cookies it needs to work. There are no analytics, advertising or tracking cookies.</p>
        <ul>
          <li><strong>minnly_session</strong>: keeps you signed in for up to 30 days.</li>
          <li><strong>minnly_age</strong>: remembers for one hour that you passed the age check while you set up.</li>
          <li><strong>minnly_b</strong>: a random browser token so a failed age check is remembered.</li>
        </ul>
        <p>Your browser also stores whether you dismissed the cookie notice.</p>
      </main>
    </>
  );
}
