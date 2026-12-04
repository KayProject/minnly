import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell } from "@/ui/app/AppShell";
import { GiftPage } from "./GiftPage";

export const metadata: Metadata = { title: "A gift for you", robots: { index: false, follow: false } };

export default function Gift() {
  return (
    <Suspense fallback={<AppShell><p className="ap-quiet">Opening your gift…</p></AppShell>}>
      <GiftPage />
    </Suspense>
  );
}
