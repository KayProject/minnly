import { PillLink } from "../kit/PillButton";

/** The main button: start a budget. */
export function StartCta({ className }: { className?: string }) {
  return <PillLink href="/start" className={className}>Start a budget</PillLink>;
}
