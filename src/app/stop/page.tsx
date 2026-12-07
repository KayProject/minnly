import type { Metadata } from "next";
import { Suspense } from "react";
import { DocShell } from "@/ui/parts/DocShell";
import { PillButton } from "@/ui/kit/PillButton";

export const metadata: Metadata = { title: "Stop emails", robots: { index: false, follow: false } };

// The footer link in a gift email lands here. One press stops every email Minnly would send that address.
type Search = Promise<{ k?: string; done?: string }>;

export default function Page({ searchParams }: { searchParams: Search }) {
  return (
    <DocShell fit>
      <h1>Stop emails</h1>
      <Suspense fallback={null}>
        <Choice searchParams={searchParams} />
      </Suspense>
    </DocShell>
  );
}

async function Choice({ searchParams }: { searchParams: Search }) {
  const { k, done } = await searchParams;
  const valid = typeof k === "string" && /^[0-9a-f]{64}$/.test(k);
  return done ? (
        <p className="lede">Done. Minnly won&apos;t email this address again.</p>
      ) : valid ? (
        <>
          <p className="lede">Minnly will stop emailing this address, including links to gifts people send you.</p>
          <form method="post" action={`/api/mail/stop?k=${k}`}>
            <PillButton type="submit">Stop emails</PillButton>
          </form>
        </>
      ) : (
        <p className="lede">This link is missing part of its address. Open it again from the email.</p>
      );
}
