"use client";
import { createContext, useContext } from "react";
import { PillButton, PillLink } from "../kit/PillButton";

/** What the main button does. Default: start a budget. Someone arriving from a gift link gets "Open your gift" instead. */
export type Cta = { label: string; onClick?: () => void; href?: string; receiver?: boolean };
const START: Cta = { label: "Start a budget", href: "/start" };
export const CtaContext = createContext<Cta>(START);
export const useCta = () => useContext(CtaContext);

/** `label` replaces the giver's wording only; a gift recipient always sees their own. */
export function StartCta({ className, label }: { className?: string; label?: string }) {
  const cta = useCta();
  const text = cta.receiver ? cta.label : label ?? cta.label;
  if (cta.onClick) return <PillButton className={className} onClick={cta.onClick}>{text}</PillButton>;
  return <PillLink href={cta.href ?? "/start"} className={className}>{text}</PillLink>;
}
