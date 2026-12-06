"use client";
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import gsap from "gsap";
import Link from "next/link";
import { Mark } from "../parts/Mark";
import { Wordmark } from "../parts/Wordmark";
import { Sheet } from "./Sheet";
import { ThemeToggle } from "./ThemeToggle";
import { PillArrow } from "../kit/PillButton";
import { installPreview, PREVIEW } from "@/lib/preview";
import "./app.css";

installPreview();

export type MenuItem = { label: string; href?: string; onClick?: () => void };

/** Things the person can do from here. */
function Menu({ items, intro }: { items: MenuItem[]; intro?: { title: string; line: string } }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ap-menu" aria-label="Menu" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {/* Remix Icon. */}
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M3 4H21V6H3V4ZM3 11H21V13H3V11ZM3 18H21V20H3V18Z" /></svg>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={intro?.title ?? "Menu"} hideTitle={!intro}>
        {intro && <p className="ap-menu-line">{intro.line}</p>}
        {/* Our pill buttons: the first is the main one, the rest are the neutral second style. */}
        <nav className="ap-menu-list" aria-label="Menu">
          {items.map((m, i) => {
            const cls = i === 0 ? "pill pill-solid" : "pill pill-solid pill-bare pill-soft";
            const inner = <><span className="pill-text">{m.label}</span>{i === 0 && <span className="pill-chip" aria-hidden="true"><PillArrow /></span>}</>;
            return m.href
              ? <Link key={m.label} className={cls} href={m.href}>{inner}</Link>
              : <button key={m.label} type="button" className={cls} onClick={() => { setOpen(false); m.onClick?.(); }}>{inner}</button>;
          })}
        </nav>
      </Sheet>
    </>
  );
}

// On gift pages the menu explains Minnly to the person who received the gift, then offers one way in.
const DEFAULT_MENU: MenuItem[] = [{ label: "Start a budget", href: "/start" }];
const DEFAULT_INTRO = { title: "Give a gift of your own", line: "Set a monthly budget, then send gifts like this one to the people you care about. You choose the amount, they choose what it becomes." };

/** The mark and name on the left; `end` and the menu on the right. */
export function AppHeader({ end, menu = DEFAULT_MENU }: { end?: ReactNode; menu?: MenuItem[] }) {
  return (
    <header className="ap-bar">
      <Link className="ap-brand" href="/" aria-label="Minnly home"><Mark /><Wordmark /></Link>
      <div className="ap-bar-end">
        {PREVIEW && <span className="ap-preview" title="Sample data stands in for the contract and wallets">Preview</span>}
        {end}
        <ThemeToggle />
        <Menu items={menu} intro={menu === DEFAULT_MENU ? DEFAULT_INTRO : undefined} />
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
          {/* Remix Icon. */}
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M10.8284 12.0007L15.7782 16.9504L14.364 18.3646L8 12.0007L14.364 5.63672L15.7782 7.05093L10.8284 12.0007Z" /></svg>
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
/** The title block that sits in the coloured card on top: an optional small line, the title, and a line under it. */
export function HeroHead({ eyebrow, title, sub, headingRef }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; headingRef?: Ref<HTMLHeadingElement> }) {
  return (
    <div className="ap-head ap-hero-head">
      {eyebrow && <p className="ap-eyebrow">{eyebrow}</p>}
      <h1 className="ap-title" ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
      {sub && <div className="ap-sub">{sub}</div>}
    </div>
  );
}

/**
 * Every screen is built in layers on the dark frame: a coloured card on top holds the header, the step bars
 * and `hero` (the title, or the money); a light panel below holds the content; `actions` are pinned at the bottom
 * of the panel, or on a dark band between the two when `band` is set. `gift` puts the gift picture at the top of
 * the panel; `step` names the current screen so each new one rises into place.
 */
export function AppShell({ children, end, gift = "none", step, nav, actions, menu, hero, band = false }: { children?: ReactNode; end?: ReactNode; gift?: "closed" | "open" | "none"; wide?: boolean; step?: string; nav?: ReactNode; actions?: ReactNode; menu?: MenuItem[]; hero?: ReactNode; band?: boolean }) {
  return (
    <div className="ap">
      <div className="ap-panel is-layered">
        <div className="ap-hero">
          <AppHeader end={end} menu={menu} />
          {nav}
          {hero && <Flow step={`${step}-hero`}>{hero}</Flow>}
        </div>
        {band && actions && <div className="ap-band" key={step}>{actions}</div>}
        <div className={`ap-lower${band ? " is-banded" : ""}`}>
          <main className="ap-drawer">
            <span className="ap-drawer-grip" aria-hidden="true" />
            <div className="ap-drawer-in">
              {gift !== "none" && (
                <img className={`ap-gift-top is-${gift}`} src={gift === "open" ? "/gift/open-sm.webp" : "/gift/closed-sm.webp"} alt="" width={160} height={160} aria-hidden="true" />
              )}
              <Flow step={step}>{children}</Flow>
            </div>
          </main>
          {/* Keyed by step: a fresh button per screen, so a click that changes the screen can't land on the next screen's button. */}
          {!band && actions && <div className="ap-dock" key={step}>{actions}</div>}
        </div>
      </div>
    </div>
  );
}
