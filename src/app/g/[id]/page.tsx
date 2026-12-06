import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/ui/app/AppShell";
import { GiftEntry } from "./GiftEntry";

export const metadata: Metadata = { title: "A gift for you", robots: { index: false, follow: false } };

export default function Gift() {
  return (
    <Suspense fallback={<AppShell><p className="ap-quiet">Opening your gift…</p></AppShell>}>
      <GiftEntry />
    </Suspense>
  );
}
