import type { Metadata } from "next";
import { GiverHome } from "./GiverHome";

export const metadata: Metadata = { title: "Your gifts", robots: { index: false, follow: false } };

export default function AppPage() {
  return <GiverHome />;
}
