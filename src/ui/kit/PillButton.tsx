import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

// Pill button: on hover the chip slides from the right edge to the left and turns 45°,
// the padding swaps sides and the fill changes to the accent. `chip={false}` gives a plain pill.
// Theme it with the --pill-* variables.
export type PillVariant = "solid" | "ghost" | "glass";

const cls = (variant: PillVariant, chip: boolean, extra?: string) => ["pill", `pill-${variant}`, chip ? "" : "pill-bare", extra].filter(Boolean).join(" ");

// Remix Icon.
export function PillArrow() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
      <path d="M16.0037 9.41421L7.39712 18.0208L5.98291 16.6066L14.5895 8H7.00373V6H18.0037V17H16.0037V9.41421Z" />
    </svg>
  );
}

function Inner({ children, mark, chip }: { children: ReactNode; mark?: ReactNode; chip: boolean }) {
  return (
    <>
      <span className="pill-text">{children}</span>
      {chip && <span className="pill-chip" aria-hidden="true">{mark ?? <PillArrow />}</span>}
    </>
  );
}

export function PillLink({ children, variant = "solid", mark, chip = true, className, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: PillVariant; mark?: ReactNode; chip?: boolean }) {
  return <a className={cls(variant, chip, className)} {...rest}><Inner mark={mark} chip={chip}>{children}</Inner></a>;
}

export function PillButton({ children, variant = "solid", mark, chip = true, className, type = "button", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: PillVariant; mark?: ReactNode; chip?: boolean }) {
  return <button type={type} className={cls(variant, chip, className)} {...rest}><Inner mark={mark} chip={chip}>{children}</Inner></button>;
}
