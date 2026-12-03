import type { Metadata } from "next";
import { Topbar } from "@/ui/parts/Topbar";
import { GiverHome } from "./GiverHome";

export const metadata: Metadata = { title: "Your gifts", robots: { index: false, follow: false } };

export default function AppPage() {
  return (
    <>
      <Topbar />
      <main className="wrap"><GiverHome /></main>
    </>
  );
}
