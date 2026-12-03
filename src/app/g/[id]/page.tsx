import type { Metadata } from "next";
import { Suspense } from "react";
import { Topbar } from "@/ui/parts/Topbar";
import { GiftPage } from "./GiftPage";

export const metadata: Metadata = { title: "A gift for you", robots: { index: false, follow: false } };

export default function Gift() {
  return (
    <>
      <Topbar />
      <main className="wrap"><Suspense fallback={<p className="muted">Opening your gift…</p>}><GiftPage /></Suspense></main>
    </>
  );
}
