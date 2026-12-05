import type { Metadata } from "next";
import { DocShell } from "@/ui/parts/DocShell";

export const metadata: Metadata = { title: "Cookie policy", alternates: { canonical: "/cookies" } };

export default function Page() {
  return (
    <DocShell>
        <h1>Cookie policy</h1>
        <p className="when">Last updated 5 December 2026. Operator: Namite Studio (remote).</p>
        <p>Minnly uses only cookies it needs to work. There are no analytics, advertising or tracking cookies.</p>
        <ul>
          <li><strong>minnly_session</strong>: keeps you signed in for up to 30 days.</li>
          <li><strong>minnly_setup</strong>: holds your setup together for up to an hour while you start a budget, then is deleted.</li>
        </ul>
        <p>Your browser also stores whether you dismissed the cookie notice.</p>
    </DocShell>
  );
}
