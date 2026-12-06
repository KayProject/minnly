"use client";
import { useEffect, useState } from "react";

/** The current year, read in the browser so a prerendered page never shows a stale one. */
export function Year() {
  const [year, setYear] = useState<number | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setYear(new Date().getFullYear()), []);
  return <span suppressHydrationWarning>{year ?? ""}</span>;
}
