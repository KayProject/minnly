import type { Metadata } from "next";
import { StartFlow } from "./StartFlow";

export const metadata: Metadata = { title: "Start a budget", alternates: { canonical: "/start" } };

export default function Start() {
  return <StartFlow />;
}
