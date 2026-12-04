import type { Metadata } from "next";
import { FrontPage } from "@/ui/front/FrontPage";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return <FrontPage />;
}
