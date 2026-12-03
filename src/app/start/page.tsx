import type { Metadata } from "next";
import { Topbar } from "@/ui/parts/Topbar";
import { StartFlow } from "./StartFlow";

export const metadata: Metadata = { title: "Start a budget", alternates: { canonical: "/start" } };

export default function Start() {
  return (
    <>
      <Topbar />
      <main className="wrap"><StartFlow /></main>
    </>
  );
}
