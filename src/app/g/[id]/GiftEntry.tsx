"use client";
import { useState, useSyncExternalStore } from "react";
import { useParams } from "next/navigation";
import { FrontPage } from "@/ui/front/FrontPage";
import { CtaContext } from "@/ui/front/Cta";
import { CookieNotice } from "@/ui/parts/CookieNotice";
import { previewAt } from "@/lib/preview";
import { GiftPage } from "./GiftPage";

const never = () => () => {};

/**
 * A gift link opens on the landing page first, with "Open your gift" as the main button.
 * Once opened in this tab, reloading the link goes straight to the gift.
 */
export function GiftEntry() {
  const { id } = useParams<{ id: string }>();
  const key = `minnly_opened_${id}`;
  const seen = useSyncExternalStore(never, () => sessionStorage.getItem(key) === "1" || previewAt() !== null, () => false);
  const [open, setOpen] = useState(false);
  if (seen || open) return <GiftPage />;
  const enter = () => {
    sessionStorage.setItem(key, "1");
    window.scrollTo({ top: 0 });
    setOpen(true);
  };
  return (
    <CtaContext.Provider value={{ label: "Open your gift", onClick: enter, receiver: true }}>
      <FrontPage />
      <CookieNotice />
    </CtaContext.Provider>
  );
}
