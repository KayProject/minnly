import type { Metadata } from "next";
import { FrontPage } from "@/ui/front/FrontPage";
import { CookieNotice } from "@/ui/parts/CookieNotice";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return (
    <>
      <FrontPage />
      <CookieNotice />
    </>
  );
}
