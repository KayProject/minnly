"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import Link from "next/link";
import { Mark } from "../parts/Mark";
import { Sheet } from "./Sheet";
import { installPreview, PREVIEW } from "@/lib/preview";
import "./app.css";

installPreview();

export type MenuItem = { label: string; href?: string; onClick?: () => void };

/** Things the person can do from here. */
function Menu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ap-menu" aria-label="Menu" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {/* Phosphor List, bold weight. */}
        <svg viewBox="0 0 256 256" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M228,128a12,12,0,0,1-12,12H40a12,12,0,0,1,0-24H216A12,12,0,0,1,228,128ZM40,76H216a12,12,0,0,0,0-24H40a12,12,0,0,0,0,24ZM216,180H40a12,12,0,0,0,0,24H216a12,12,0,0,0,0-24Z" /></svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu" hideTitle>
        <nav className="ap-menu-list" aria-label="Menu">
          {items.map((m) => m.href
            ? <Link key={m.label} href={m.href}>{m.label}</Link>
            : <button key={m.label} type="button" onClick={() => { setOpen(false); m.onClick?.(); }}>{m.label}</button>)}
        </nav>
      </Sheet>
    </>
  );
}

const DEFAULT_MENU: MenuItem[] = [{ label: "Give a gift of your own", href: "/start" }];

/** The mark and name on the left; `end` and the menu on the right. */
export function AppHeader({ end, menu = DEFAULT_MENU }: { end?: ReactNode; menu?: MenuItem[] }) {
  return (
    <header className="ap-bar">
      <Link className="ap-brand" href="/" aria-label="Minnly home"><Mark /><span>Minnly</span></Link>
      <div className="ap-bar-end">
        {PREVIEW && <span className="ap-preview" title="Sample data stands in for the contract and wallets">Preview</span>}
        {end}
        <Menu items={menu} />
      </div>
    </header>
  );
}

/** Back on the left and the step bars beside it, in one row. */
export function StepNav({ onBack, n, total, label, disabled }: { onBack?: () => void; n: number; total: number; label: string; disabled?: boolean }) {
  return (
    <div className="ap-nav">
      {onBack ? (
        <button type="button" className="ap-back" disabled={disabled} onClick={onBack} aria-label="Back">
          {/* Phosphor CaretLeft, bold weight. */}
          <svg viewBox="0 0 256 256" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M168.49,199.51a12,12,0,0,1-17,17l-80-80a12,12,0,0,1,0-17l80-80a12,12,0,0,1,17,17L97,128Z" /></svg>
        </button>
      ) : null}
      <div className="st-progress" role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={total} aria-valuenow={n} aria-valuetext={`Step ${n} of ${total}`}>
        {Array.from({ length: total }, (_, i) => <span key={i} className={i < n ? "is-on" : ""} />)}
      </div>
    </div>
  );
}

const still = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The middle of the card. Each new `step` rises into place. */
function Flow({ step, children }: { step?: string; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const n = inner.current;
    if (!n || !n.children.length || still()) return;
    const tween = gsap.fromTo(n.children, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: "power3.out", stagger: 0.04, clearProps: "transform,opacity,visibility" });
    return () => { tween.kill(); };
  }, [step]);
  return <div ref={inner} className="ap-flow-in">{children}</div>;
}

/**
 * One light card on the dark frame, the same shape on every screen: header and `nav` pinned at the top,
 * the content centred in the middle, `actions` pinned at the bottom so buttons never move.
 * `gift` picks the picture that opens the content; `step` names the current screen.
 */
export function AppShell({ children, end, gift = "closed", step, nav, actions, menu }: { children: ReactNode; end?: ReactNode; gift?: "closed" | "open" | "none"; wide?: boolean; step?: string; nav?: ReactNode; actions?: ReactNode; menu?: MenuItem[] }) {
  return (
    <div className="ap">
      <div className="ap-panel">
        <div className="ap-top">
          <AppHeader end={end} menu={menu} />
          {nav}
        </div>
        <main className="ap-mid">
          <div className="ap-center">
            {gift !== "none" && (
              <img className={`ap-gift-top is-${gift}`} src={gift === "open" ? "/gift/open-sm.webp" : "/gift/closed-sm.webp"} alt="" width={160} height={160} aria-hidden="true" />
            )}
            <Flow step={step}>{children}</Flow>
          </div>
        </main>
        {/* Keyed by step: a fresh button per screen, so a click that changes the screen can't land on the next screen's button. */}
        {actions && <div className="ap-dock" key={step}>{actions}</div>}
      </div>
    </div>
  );
}
