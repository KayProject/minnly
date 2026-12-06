"use client";
import { createContext, useContext } from "react";
import { PillButton, PillLink } from "../kit/PillButton";

/** What the main button does. Default: start a budget. Someone arriving from a gift link gets "Open your gift" instead. */
export type Cta = { label: string; onClick?: () => void; href?: string; receiver?: boolean };
const START: Cta = { label: "Start a budget", href: "/start" };
export const CtaContext = createContext<Cta>(START);
export const useCta = () => useContext(CtaContext);

export function StartCta({ className }: { className?: string }) {
  const cta = useCta();
  if (cta.onClick) return <PillButton className={className} onClick={cta.onClick}>{cta.label}</PillButton>;
  return <PillLink href={cta.href ?? "/start"} className={className}>{cta.label}</PillLink>;
}
