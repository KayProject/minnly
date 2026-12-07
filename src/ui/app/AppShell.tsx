"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import gsap from "gsap";
import Link from "next/link";
import { Mark } from "../parts/Mark";
import { Wordmark } from "../parts/Wordmark";
import { ThemeToggle } from "./ThemeToggle";
import { PillArrow } from "../kit/PillButton";
import { installPreview, PREVIEW } from "@/lib/preview";
import "./app.css";

installPreview();

export type MenuItem = { label: string; href?: string; onClick?: () => void; icon?: ReactNode; on?: boolean; dividerBefore?: boolean };
/** The card at the top of the menu: who or what this is, a quiet line under it, and a picture. */
export type MenuHead = { title: string; sub: string; pic?: string };

/** A motion token in milliseconds; the build may write it in seconds (".36s"). */
const ms = (name: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return (parseFloat(v) || 0) * (v.endsWith("ms") ? 1 : v.endsWith("s") ? 1000 : 1);
};
const HAMBURGER = "M3 4H21V6H3V4ZM3 11H21V13H3V11ZM3 18H21V20H3V18Z";
const CLOSE = "M12 10.586l4.95-4.95 1.414 1.414-4.95 4.95 4.95 4.95-1.414 1.414-4.95-4.95-4.95 4.95-1.414-1.414 4.95-4.95-4.95-4.95L7.05 5.636z";

/**
 * Things the person can do from here, in a modal that grows out of the menu button. A list of actions
 * opens just below the button, which turns into a close button meanwhile; the gift page's short pitch
 * lands in the centre over a dimmed page. Escape or a tap outside closes it, and focus goes back to the button.
 */
function Menu({ items, intro, head }: { items: MenuItem[]; intro?: { title: string; line: string }; head?: MenuHead }) {
  const btn = useRef<HTMLButtonElement>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();

  // Anchored list: scales out from the button's centre to its place just below the button.
  // Centred pitch: the box starts at the button's size and place and moves out to the middle.
  const grow = (d: HTMLDialogElement, out: boolean) => {
    const b = btn.current!.getBoundingClientRect();
    const r = d.getBoundingClientRect();
    const opts = { duration: ms(out ? "--motion-base" : "--motion-slow"), easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" as const };
    let frames: Keyframe[];
    if (intro) {
      const dx = b.left + b.width / 2 - (r.left + r.width / 2);
      const dy = b.top + b.height / 2 - (r.top + r.height / 2);
      frames = [{ transform: `translate(${dx}px, ${dy}px) scale(${b.width / r.width}, ${b.height / r.height})`, opacity: 0 }, { transform: "none", opacity: 1 }];
    } else {
      d.style.transformOrigin = `${b.left + b.width / 2 - r.left}px ${b.top + b.height / 2 - r.top}px`;
      frames = [{ transform: "scale(0.3)", opacity: 0 }, { transform: "none", opacity: 1 }];
    }
    return d.animate(out ? [...frames].reverse() : frames, opts);
  };

  const show = () => {
    const d = dlg.current!;
    const b = btn.current!.getBoundingClientRect();
    d.style.setProperty("--mn-top", `${b.top}px`);
    d.style.setProperty("--mn-right", `${window.innerWidth - b.right}px`);
    d.style.setProperty("--mn-size", `${b.width}px`);
    d.classList.remove("is-closing");
    d.showModal();
    setOpen(true);
    // Focus rests on the panel, not on a button inside it, so nothing lights up on open.
    d.focus({ preventScroll: true });
    grow(d, false);
  };

  const hide = async (refocus = true) => {
    const d = dlg.current;
    if (!d?.open || d.classList.contains("is-closing")) return;
    d.classList.add("is-closing");
    setOpen(false);
    await grow(d, true).finished.catch(() => {});
    d.close();
    d.classList.remove("is-closing");
    d.getAnimations().forEach((a) => a.cancel());
    if (refocus) btn.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const away = () => hide(false);
    window.addEventListener("resize", away);
    return () => window.removeEventListener("resize", away);
  });

  // Arrow keys move between items, Home and End jump.
  const keys = (e: React.KeyboardEvent) => {
    const list = [...dlg.current!.querySelectorAll<HTMLElement>("[role^=menuitem]")];
    if (!list.length) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i < 0 ? list.length - 1 : i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
  };

  const pick = (m: MenuItem) => { hide(false); m.onClick?.(); };
  return (
    <>
      <button ref={btn} type="button" className="ap-menu" aria-label="Menu" aria-haspopup="dialog" aria-expanded={open} aria-controls={id}
        onClick={() => (open ? hide() : show())}>
        {/* Remix Icon. */}
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d={open && !intro ? CLOSE : HAMBURGER} /></svg>
      </button>
      <dialog ref={dlg} id={id} tabIndex={-1} className={`mn${intro ? " is-pitch" : ""}`} aria-label={intro?.title ?? "Menu"} onKeyDown={keys}
        onCancel={(e) => { e.preventDefault(); hide(); }}
        onClick={(e) => { if (e.target === e.currentTarget) { const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) hide(); } }}>
        <button type="button" className={intro ? "mn-x" : "mn-x sr-only"} aria-label="Close" onClick={() => hide()}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d={CLOSE} /></svg>
        </button>
        {intro ? (
          <div className="mn-pitch">
            <img className="mn-pic" src="/gift/closed-sm.webp" alt="" width={112} height={112} />
            <h2 className="mn-title">{intro.title}</h2>
            <p className="mn-line">{intro.line}</p>
            {items.map((m) => (
              <Link key={m.label} className="pill pill-solid mn-pill" href={m.href ?? "/"} onClick={() => hide(false)}>
                <span className="pill-text">{m.label}</span><span className="pill-chip" aria-hidden="true"><PillArrow /></span>
              </Link>
            ))}
          </div>
        ) : (
          <>
            {head && (
              <div className="mn-head">
                <span className="mn-head-t"><strong>{head.title}</strong><span>{head.sub}</span></span>
                {head.pic && <img className="mn-head-pic" src={head.pic} alt="" width={48} height={48} />}
              </div>
            )}
            <div className="mn-list" role="menu" aria-label="Menu">
              {items.map((m, i) => {
                const inner = <>
                  {m.icon && <span className="mn-ic" aria-hidden="true">{m.icon}</span>}
                  <span className="mn-label">{m.label}</span>
                  {m.on !== undefined && <span className={`mn-switch${m.on ? " is-on" : ""}`} aria-hidden="true"><i /></span>}
                </>;
                const cls = `mn-row${m.dividerBefore ? " has-divider" : ""}`;
                const style = { "--i": i } as React.CSSProperties;
                return m.href ? (
                  <Link key={m.label} role="menuitem" className={cls} href={m.href} onClick={() => hide(false)} style={style}>{inner}</Link>
                ) : m.on !== undefined ? (
                  <button key={m.label} role="menuitemcheckbox" aria-checked={m.on} type="button" className={cls} onClick={() => m.onClick?.()} style={style}>{inner}</button>
                ) : (
                  <button key={m.label} role="menuitem" type="button" className={cls} onClick={() => pick(m)} style={style}>{inner}</button>
                );
              })}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

// On gift pages the menu explains Minnly to the person who received the gift, then offers one way in.
const DEFAULT_MENU: MenuItem[] = [{ label: "Start a budget", href: "/start" }];
const DEFAULT_INTRO = { title: "Give a gift of your own", line: "Set a monthly budget, then send gifts like this one to the people you care about. You choose the amount, they choose what it becomes." };

/** The mark and name on the left; `end` and the menu on the right. */
export function AppHeader({ end, menu = DEFAULT_MENU, menuHead }: { end?: ReactNode; menu?: MenuItem[]; menuHead?: MenuHead }) {
  return (
    <header className="ap-bar">
      <Link className="ap-brand" href="/" aria-label="Minnly home"><Mark /><Wordmark /></Link>
      <div className="ap-bar-end">
        {PREVIEW && <span className="ap-preview" title="Sample data stands in for the contract and wallets">Preview</span>}
        {end}
        <ThemeToggle />
        <Menu items={menu} head={menuHead} intro={menu === DEFAULT_MENU ? DEFAULT_INTRO : undefined} />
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
export function AppShell({ children, end, gift = "none", step, nav, actions, menu, menuHead, hero, band = false }: { children?: ReactNode; end?: ReactNode; gift?: "closed" | "open" | "none"; wide?: boolean; step?: string; nav?: ReactNode; actions?: ReactNode; menu?: MenuItem[]; menuHead?: MenuHead; hero?: ReactNode; band?: boolean }) {
  return (
    <div className="ap">
      <div className="ap-panel is-layered">
        <div className="ap-hero">
          <AppHeader end={end} menu={menu} menuHead={menuHead} />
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
